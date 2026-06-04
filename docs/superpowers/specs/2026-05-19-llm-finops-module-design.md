# LLM FinOps Module — Design Spec

## Overview

Full-scope LLM observability across all services: cognitive enrichment, deep analysis, and embeddings. Tracks token usage, latency, errors, and costs (real spend for OpenAI + imputed/shadow pricing for Claude Max) to quantify subscription savings. Surfaces as draggable widgets in the existing dashboard grid system.

## Scope

- All LLM calls: triage, full enrichment, campaign analysis, embeddings
- All providers: Claude proxy, OpenAI direct, Ollama
- Real cost tracking (pay-per-token providers) + imputed cost (flat-rate Claude Max at API rates)
- Dashboard widgets for the existing customizable grid
- No alerting, budgets, or forecasting

## Data Model

### `llm_calls` table

```sql
CREATE TABLE llm_calls (
    call_id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    observation_id   UUID REFERENCES observations(observation_id),
    campaign_id      UUID,
    service          TEXT NOT NULL,        -- 'cognitive' | 'deep_analysis'
    tier             TEXT NOT NULL,        -- 'triage' | 'full' | 'embedding' | 'campaign_analysis'
    provider         TEXT NOT NULL,        -- 'claude/sonnet-4' | 'openai/gpt-4.1-nano' | etc.
    model            TEXT NOT NULL,        -- API model ID
    input_tokens     INTEGER NOT NULL DEFAULT 0,
    output_tokens    INTEGER NOT NULL DEFAULT 0,
    total_tokens     INTEGER GENERATED ALWAYS AS (input_tokens + output_tokens) STORED,
    latency_ms       INTEGER NOT NULL DEFAULT 0,
    cache_hit        BOOLEAN NOT NULL DEFAULT FALSE,
    success          BOOLEAN NOT NULL DEFAULT TRUE,
    error            TEXT,
    real_cost_usd    NUMERIC(10,6) NOT NULL DEFAULT 0,
    imputed_cost_usd NUMERIC(10,6) NOT NULL DEFAULT 0,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_llm_calls_created   ON llm_calls (created_at);
CREATE INDEX idx_llm_calls_service   ON llm_calls (service, created_at);
CREATE INDEX idx_llm_calls_provider  ON llm_calls (provider, created_at);
CREATE INDEX idx_llm_calls_obs       ON llm_calls (observation_id) WHERE observation_id IS NOT NULL;
```

### Materialized view — daily cost rollup

```sql
CREATE MATERIALIZED VIEW mv_llm_daily_costs AS
SELECT
    date_trunc('day', created_at) AS day,
    service,
    provider,
    model,
    tier,
    COUNT(*)                        AS call_count,
    SUM(input_tokens)               AS total_input_tokens,
    SUM(output_tokens)              AS total_output_tokens,
    SUM(real_cost_usd)              AS total_real_cost,
    SUM(imputed_cost_usd)           AS total_imputed_cost,
    AVG(latency_ms)::INTEGER        AS avg_latency_ms,
    COUNT(*) FILTER (WHERE NOT success) AS error_count,
    COUNT(*) FILTER (WHERE cache_hit)   AS cache_hits
FROM llm_calls
GROUP BY day, service, provider, model, tier;

CREATE UNIQUE INDEX ON mv_llm_daily_costs (day, service, provider, model, tier);
```

### Pricing configuration

Hardcoded in Python (changes rarely, no DB table needed):

```python
# USD per 1M tokens — sourced from official pricing pages (May 2026)
PRICING = {
    "claude-sonnet-4":        {"input": 3.00,  "output": 15.00},
    "claude-opus-4":          {"input": 5.00,  "output": 25.00},
    "claude-haiku-4":         {"input": 1.00,  "output": 5.00},
    "gpt-4.1-nano":           {"input": 0.10,  "output": 0.40},
    "gpt-4.1-mini":           {"input": 0.40,  "output": 1.60},
    "text-embedding-3-small": {"input": 0.02,  "output": 0.00},
    "text-embedding-3-large": {"input": 0.13,  "output": 0.00},
}

# Flat-rate providers: real_cost = 0, imputed_cost = API rate equivalent
FLAT_RATE_PROVIDERS = {"claude/sonnet-4", "claude/opus-4", "claude/haiku-4"}
```

## Provider Changes (Python)

### LLMResult dataclass

`complete()` returns structured data instead of a raw string:

```python
@dataclass
class LLMResult:
    text: str
    input_tokens: int
    output_tokens: int
    model: str
```

- `OpenAICompatibleProvider.complete()` — extracts `resp.usage.prompt_tokens` and `resp.usage.completion_tokens` from the API response
- `OllamaProvider.complete()` — extracts from Ollama's `eval_count` / `prompt_eval_count` response fields
- Both return `LLMResult` instead of `str`

### ProviderPool changes

- Wraps each call with `time.monotonic()` start/end for latency
- After each call (success or failure), writes a row to `llm_calls` via an async insert
- Cache hits (Redis content-hash match) write a row with `cache_hit=True`, zero tokens/latency
- Gets `db_pool` reference from the worker at startup (no new connections)

### Cost calculation

```python
def calculate_costs(provider: str, model: str, input_tokens: int, output_tokens: int):
    prices = PRICING.get(model, {"input": 0, "output": 0})
    imputed = (input_tokens * prices["input"] / 1_000_000) + (output_tokens * prices["output"] / 1_000_000)
    real = 0.0 if provider in FLAT_RATE_PROVIDERS else imputed
    return real, imputed
```

### Services covered

| Service                      | Tier                | What changes                              |
| ---------------------------- | ------------------- | ----------------------------------------- |
| Cognitive worker — triage    | `triage`            | Pool captures tokens + latency            |
| Cognitive worker — full      | `full`              | Pool captures tokens + latency            |
| Cognitive worker — embedding | `embedding`         | `_get_embedding()` captures resp.usage    |
| Cognitive worker — cache hit | `triage`/`full`     | Writes cache_hit=True row, zero tokens    |
| Deep analysis worker         | `campaign_analysis` | `call_llm()` captures resp.usage + timing |

## API Endpoints

Extend existing `stats.controller.ts` and `stats.repository.ts`:

| Endpoint                                           | Returns                                                                            |
| -------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `GET /v1/stats/llm/summary?period=24h\|7d\|30d`    | Total calls, tokens, real cost, imputed cost, savings, cache hit rate, avg latency |
| `GET /v1/stats/llm/timeseries?period=24h\|7d\|30d` | Hourly (24h) or daily (7d/30d) buckets: calls, tokens, cost, errors                |
| `GET /v1/stats/llm/by-model?period=24h\|7d\|30d`   | Per-model: calls, tokens, cost, avg latency, error rate                            |
| `GET /v1/stats/llm/by-service?period=24h\|7d\|30d` | Per-service breakdown                                                              |
| `GET /v1/stats/llm/by-tier?period=24h\|7d\|30d`    | Per-tier breakdown                                                                 |

Queries use `llm_calls` directly for 24h, `mv_llm_daily_costs` for 7d/30d.

## Dashboard Widgets

Register in the existing widget registry. Available on any grid page.

| Widget                    | Type            | Data source                                                           |
| ------------------------- | --------------- | --------------------------------------------------------------------- |
| **LLM Cost KPI**          | KPI card        | `llm/summary` — real spend, imputed cost, savings $ and %             |
| **Token Usage KPI**       | KPI card        | `llm/summary` — total tokens, input/output split, avg per observation |
| **LLM Cost Timeline**     | Line chart      | `llm/timeseries` — real vs imputed cost over time                     |
| **Token Volume Timeline** | Area chart      | `llm/timeseries` — input/output tokens stacked                        |
| **Model Distribution**    | Donut chart     | `llm/by-model` — call share by model                                  |
| **Model Performance**     | Table           | `llm/by-model` — calls, avg latency, error rate, cost per model       |
| **Provider Health**       | Status cards    | `llm/by-model` — circuit state, failures, last success                |
| **Cache Efficiency**      | KPI + sparkline | `llm/summary` + `llm/timeseries` — hit rate %, trend                  |
| **Cost per Tier**         | Stacked bar     | `llm/by-tier` — triage vs full vs embedding vs campaign               |
| **Error Rate**            | Sparkline       | `llm/timeseries` — failed calls over time                             |

Components live in `src/features/llm-finops/`. Follow existing widget patterns (recharts, design tokens, loading states).

## Audit Trail Integration

LLM calls write to `llm_calls` (detailed metrics) and also emit audit log entries for significant events:

- `llm.circuit_opened` — when a provider circuit breaker opens (details: provider, failure count)
- `llm.circuit_closed` — when a provider recovers
- `llm.provider_exhausted` — when all providers fail for a call

Normal enrichment calls do NOT write to `audit_log` (too high volume). The `llm_calls` table serves as the detailed audit trail for LLM operations.

## Implementation Order

1. **Migration** — create `llm_calls` table + materialized view
2. **Provider layer** — `LLMResult` dataclass, update `complete()` signatures, capture `resp.usage`
3. **Pool layer** — latency timing, DB writes, cost calculation, cache hit tracking
4. **Deep analysis + embedding** — same pattern applied to remaining LLM consumers
5. **API endpoints** — stats controller/repository extensions
6. **Dashboard widgets** — components + widget registry
7. **Materialized view refresh** — add to existing scheduled refresh pattern
