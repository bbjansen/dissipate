# LLM FinOps Module Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Track all LLM calls (tokens, latency, costs) across cognitive enrichment, deep analysis, and embeddings — then surface it via dashboard widgets showing real spend, imputed costs, and subscription savings.

**Architecture:** New `llm_calls` table captures per-call metrics from all LLM consumers. Python workers write rows via async DB inserts. NestJS stats module exposes aggregated endpoints. Dashboard widgets fetch and visualize via the existing grid system.

**Tech Stack:** PostgreSQL (table + materialized view), Python asyncpg (writes), NestJS/Drizzle (reads), React/Recharts (widgets), React Query (data fetching)

**Spec:** `docs/superpowers/specs/2026-05-19-llm-finops-module-design.md`

---

### Task 1: Database Migration — `llm_calls` table

**Files:**

- Create: `src/infrastructure/database/migrations/0009_llm_calls.sql`

- [ ] **Step 1: Write the migration**

```sql
-- 0009_llm_calls.sql
-- LLM call tracking for FinOps — per-call metrics across all services

CREATE TABLE IF NOT EXISTS llm_calls (
    call_id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    observation_id   UUID,
    campaign_id      UUID,
    service          TEXT NOT NULL,
    tier             TEXT NOT NULL,
    provider         TEXT NOT NULL,
    model            TEXT NOT NULL,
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

CREATE INDEX idx_llm_calls_created  ON llm_calls (created_at);
CREATE INDEX idx_llm_calls_service  ON llm_calls (service, created_at);
CREATE INDEX idx_llm_calls_provider ON llm_calls (provider, created_at);
CREATE INDEX idx_llm_calls_obs      ON llm_calls (observation_id) WHERE observation_id IS NOT NULL;

-- Daily cost rollup — refresh periodically
CREATE MATERIALIZED VIEW mv_llm_daily_costs AS
SELECT
    date_trunc('day', created_at)       AS day,
    service,
    provider,
    model,
    tier,
    COUNT(*)                            AS call_count,
    SUM(input_tokens)                   AS total_input_tokens,
    SUM(output_tokens)                  AS total_output_tokens,
    SUM(real_cost_usd)                  AS total_real_cost,
    SUM(imputed_cost_usd)              AS total_imputed_cost,
    AVG(latency_ms)::INTEGER            AS avg_latency_ms,
    COUNT(*) FILTER (WHERE NOT success) AS error_count,
    COUNT(*) FILTER (WHERE cache_hit)   AS cache_hits
FROM llm_calls
GROUP BY day, service, provider, model, tier;

CREATE UNIQUE INDEX ON mv_llm_daily_costs (day, service, provider, model, tier);
```

- [ ] **Step 2: Run migration**

```bash
docker exec -i dissipate-postgres psql -U dissipate -d dissipate_dev < src/infrastructure/database/migrations/0009_llm_calls.sql
```

Expected: `CREATE TABLE`, `CREATE INDEX` (x4), `CREATE MATERIALIZED VIEW`, `CREATE INDEX`

- [ ] **Step 3: Verify**

```bash
docker exec dissipate-postgres psql -U dissipate -d dissipate_dev -c "\d llm_calls"
```

Expected: table with all columns listed

- [ ] **Step 4: Commit**

```bash
git add src/infrastructure/database/migrations/0009_llm_calls.sql
git commit -m "feat(db): add llm_calls table and daily cost materialized view"
```

---

### Task 2: Pricing config and LLMResult dataclass

**Files:**

- Create: `services/cognitive-enrichment/src/cognitive_worker/llm/pricing.py`

- [ ] **Step 1: Create pricing module**

```python
# SPDX-License-Identifier: AGPL-3.0-only
"""LLM pricing configuration and cost calculation."""
from __future__ import annotations

from dataclasses import dataclass

# USD per 1M tokens — sourced from official pricing (May 2026)
PRICING: dict[str, dict[str, float]] = {
    "claude-sonnet-4":        {"input": 3.00,  "output": 15.00},
    "claude-opus-4":          {"input": 5.00,  "output": 25.00},
    "claude-haiku-4":         {"input": 1.00,  "output": 5.00},
    "gpt-4.1-nano":           {"input": 0.10,  "output": 0.40},
    "gpt-4.1-mini":           {"input": 0.40,  "output": 1.60},
    "text-embedding-3-small": {"input": 0.02,  "output": 0.00},
    "text-embedding-3-large": {"input": 0.13,  "output": 0.00},
}

# Flat-rate providers: real_cost = 0, imputed_cost = API rate equivalent
FLAT_RATE_PROVIDERS: set[str] = {
    "claude/sonnet-4",
    "claude/opus-4",
    "claude/haiku-4",
}


@dataclass(frozen=True, slots=True)
class LLMResult:
    """Structured result from an LLM call."""
    text: str
    input_tokens: int
    output_tokens: int
    model: str


def calculate_costs(
    provider: str,
    model: str,
    input_tokens: int,
    output_tokens: int,
) -> tuple[float, float]:
    """Return (real_cost_usd, imputed_cost_usd)."""
    prices = PRICING.get(model, {"input": 0.0, "output": 0.0})
    imputed = (
        input_tokens * prices["input"] / 1_000_000
        + output_tokens * prices["output"] / 1_000_000
    )
    real = 0.0 if provider in FLAT_RATE_PROVIDERS else imputed
    return real, imputed
```

- [ ] **Step 2: Verify syntax**

```bash
python3 -c "import ast; ast.parse(open('services/cognitive-enrichment/src/cognitive_worker/llm/pricing.py').read()); print('OK')"
```

- [ ] **Step 3: Commit**

```bash
git add services/cognitive-enrichment/src/cognitive_worker/llm/pricing.py
git commit -m "feat(llm): add pricing config and LLMResult dataclass"
```

---

### Task 3: Update providers to return LLMResult

**Files:**

- Modify: `services/cognitive-enrichment/src/cognitive_worker/llm/openai_provider.py`
- Modify: `services/cognitive-enrichment/src/cognitive_worker/llm/ollama_provider.py`
- Modify: `services/cognitive-enrichment/src/cognitive_worker/llm/provider.py`

- [ ] **Step 1: Update abstract base class**

In `provider.py`, update the `complete()` return type:

```python
# Add import at top
from __future__ import annotations
from typing import TYPE_CHECKING
if TYPE_CHECKING:
    from .pricing import LLMResult
```

Change `complete()` signature:

```python
@abc.abstractmethod
async def complete(
    self,
    messages: list[dict],
    max_tokens: int = 1024,
    temperature: float = 0.1,
    json_mode: bool = True,
) -> "LLMResult":
    """Send messages and return structured result with token usage.

    Raises ``LLMProviderError`` on failure.
    """
```

- [ ] **Step 2: Update OpenAI provider**

In `openai_provider.py`, change `complete()` to return `LLMResult`:

```python
# Add import at top
from .pricing import LLMResult
```

Replace the `complete()` method body:

```python
async def complete(
    self,
    messages: list[dict],
    max_tokens: int = 1024,
    temperature: float = 0.1,
    json_mode: bool = True,
) -> LLMResult:
    try:
        kwargs: dict = {
            "model": self._model,
            "max_tokens": max_tokens,
            "temperature": temperature,
            "messages": messages,
        }
        if json_mode:
            kwargs["response_format"] = {"type": "json_object"}

        resp = await self._client.chat.completions.create(**kwargs)
        text = (resp.choices[0].message.content or "").strip()
        usage = resp.usage
        return LLMResult(
            text=text,
            input_tokens=usage.prompt_tokens if usage else 0,
            output_tokens=usage.completion_tokens if usage else 0,
            model=resp.model or self._model,
        )
    except Exception as exc:
        raise LLMProviderError(f"[{self._name}] {exc}") from exc
```

- [ ] **Step 3: Update Ollama provider**

In `ollama_provider.py`, change `complete()` to return `LLMResult`:

```python
# Add import at top
from .pricing import LLMResult
```

Replace the `complete()` method body:

```python
async def complete(
    self,
    messages: list[dict],
    max_tokens: int = 1024,
    temperature: float = 0.1,
    json_mode: bool = True,
) -> LLMResult:
    prompt = "\n\n".join(
        f"{'System' if m['role'] == 'system' else 'User'}: {m['content']}"
        for m in messages
    )
    payload: dict = {
        "model": self._model,
        "prompt": prompt,
        "stream": False,
        "options": {
            "temperature": temperature,
            "num_predict": max_tokens,
        },
    }
    if json_mode:
        payload["format"] = "json"

    try:
        resp = await self._client.post(
            f"{self._base_url}/api/generate",
            json=payload,
        )
        resp.raise_for_status()
    except httpx.HTTPError as exc:
        raise LLMProviderError(f"[{self._name}] {exc}") from exc

    body = resp.json()
    return LLMResult(
        text=body.get("response", "").strip(),
        input_tokens=body.get("prompt_eval_count", 0),
        output_tokens=body.get("eval_count", 0),
        model=self._model,
    )
```

- [ ] **Step 4: Verify syntax**

```bash
python3 -c "import ast; ast.parse(open('services/cognitive-enrichment/src/cognitive_worker/llm/provider.py').read()); print('provider OK')"
python3 -c "import ast; ast.parse(open('services/cognitive-enrichment/src/cognitive_worker/llm/openai_provider.py').read()); print('openai OK')"
python3 -c "import ast; ast.parse(open('services/cognitive-enrichment/src/cognitive_worker/llm/ollama_provider.py').read()); print('ollama OK')"
```

- [ ] **Step 5: Commit**

```bash
git add services/cognitive-enrichment/src/cognitive_worker/llm/provider.py \
      services/cognitive-enrichment/src/cognitive_worker/llm/openai_provider.py \
      services/cognitive-enrichment/src/cognitive_worker/llm/ollama_provider.py
git commit -m "feat(llm): return LLMResult with token counts from all providers"
```

---

### Task 4: Update ProviderPool to capture metrics and write to DB

**Files:**

- Modify: `services/cognitive-enrichment/src/cognitive_worker/llm/pool.py`

- [ ] **Step 1: Add imports and call logger**

Add at top of `pool.py`:

```python
import time
import asyncpg
from .pricing import LLMResult, calculate_costs
```

Add a module-level function for async DB writes:

```python
async def _log_llm_call(
    db: asyncpg.Pool | None,
    *,
    observation_id: str | None,
    campaign_id: str | None,
    service: str,
    tier: str,
    provider: str,
    model: str,
    input_tokens: int,
    output_tokens: int,
    latency_ms: int,
    cache_hit: bool,
    success: bool,
    error: str | None,
    real_cost: float,
    imputed_cost: float,
) -> None:
    """Write a row to llm_calls. Fire-and-forget — errors are logged, not raised."""
    if db is None:
        return
    try:
        await db.execute(
            """INSERT INTO llm_calls
               (observation_id, campaign_id, service, tier, provider, model,
                input_tokens, output_tokens, latency_ms, cache_hit,
                success, error, real_cost_usd, imputed_cost_usd)
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)""",
            observation_id, campaign_id, service, tier, provider, model,
            input_tokens, output_tokens, latency_ms, cache_hit,
            success, error, real_cost, imputed_cost,
        )
    except Exception as exc:
        log.debug("llm_call_log_failed", error=str(exc))
```

- [ ] **Step 2: Add db_pool to ProviderPool**

Update the `ProviderPool` dataclass to accept a DB pool and observation context:

```python
@dataclass
class ProviderPool:
    """Multi-provider pool with two-pass enrichment and circuit breaking."""

    _triage_slots: list[_Slot] = field(default_factory=list)
    _full_slots: list[_Slot] = field(default_factory=list)
    _triage_idx: int = 0
    _full_idx: int = 0
    _db: asyncpg.Pool | None = None

    def set_db(self, db: asyncpg.Pool) -> None:
        """Set the DB pool for call logging. Called once at worker startup."""
        self._db = db
```

- [ ] **Step 3: Update `_call_tier` to capture metrics**

Replace the try/except block inside the `for i in range(len(slots))` loop in `_call_tier`:

```python
            tried += 1
            t0 = time.monotonic()
            try:
                llm_result = await slot.provider.complete(
                    messages=[
                        {"role": "system", "content": sys_msg},
                        {"role": "user", "content": prompt},
                    ],
                    max_tokens=slot.max_tokens,
                    temperature=0.1,
                )
                latency_ms = int((time.monotonic() - t0) * 1000)
                result = _parse_response(llm_result.text, required_keys)
                slot.record_success()

                real, imputed = calculate_costs(
                    slot.name, llm_result.model,
                    llm_result.input_tokens, llm_result.output_tokens,
                )
                # Fire-and-forget DB write
                asyncio.ensure_future(_log_llm_call(
                    self._db,
                    observation_id=self._current_observation_id,
                    campaign_id=None,
                    service="cognitive",
                    tier=tier,
                    provider=slot.name,
                    model=llm_result.model,
                    input_tokens=llm_result.input_tokens,
                    output_tokens=llm_result.output_tokens,
                    latency_ms=latency_ms,
                    cache_hit=False,
                    success=True,
                    error=None,
                    real_cost=real,
                    imputed_cost=imputed,
                ))

                if tier == "triage":
                    self._triage_idx = start + i + 1
                else:
                    self._full_idx = start + i + 1
                return result, slot.name
            except Exception as exc:
                latency_ms = int((time.monotonic() - t0) * 1000)
                was_probe = slot.is_probe
                slot.record_failure()

                asyncio.ensure_future(_log_llm_call(
                    self._db,
                    observation_id=self._current_observation_id,
                    campaign_id=None,
                    service="cognitive",
                    tier=tier,
                    provider=slot.name,
                    model=slot.provider.name.split("/")[-1] if "/" in slot.provider.name else "unknown",
                    input_tokens=0,
                    output_tokens=0,
                    latency_ms=latency_ms,
                    cache_hit=False,
                    success=False,
                    error=str(exc)[:500],
                    real_cost=0,
                    imputed_cost=0,
                ))

                if not was_probe:
                    log.debug(
                        f"{tier}_attempt_failed",
                        provider=slot.name,
                        error=str(exc),
                        failures=slot.failures,
                    )
```

Add `import asyncio` at the top of the file.

- [ ] **Step 4: Add observation context to enrich()**

Add a `_current_observation_id` field to `ProviderPool`:

```python
    _current_observation_id: str | None = None
```

Update `enrich()` signature to accept observation_id:

```python
    async def enrich(self, text: str, language: str, observation_id: str | None = None) -> dict:
        self._current_observation_id = observation_id
        # ... rest of method unchanged
```

- [ ] **Step 5: Verify syntax**

```bash
python3 -c "import ast; ast.parse(open('services/cognitive-enrichment/src/cognitive_worker/llm/pool.py').read()); print('OK')"
```

- [ ] **Step 6: Commit**

```bash
git add services/cognitive-enrichment/src/cognitive_worker/llm/pool.py
git commit -m "feat(llm): capture token usage, latency, and costs per LLM call"
```

---

### Task 5: Wire DB pool and observation_id in cognitive worker

**Files:**

- Modify: `services/cognitive-enrichment/src/cognitive_worker/worker.py`

- [ ] **Step 1: Pass DB pool to LLM pool on startup**

In `start()` method, after `self._llm_pool = create_llm_pool()`, add:

```python
        self._llm_pool.set_db(self._pool)
```

- [ ] **Step 2: Pass observation_id to enrich()**

In `_process_single()`, update the enrich call (around line 278):

```python
                enrichment = await self._llm_pool.enrich(text_excerpt, language, observation_id=msg.observation_id)
```

- [ ] **Step 3: Log cache hits to llm_calls**

In `_process_single()`, after the cache hit block (around line 268-273), add a call log:

```python
        if cached:
            log.info("cache_hit", text_hash=text_hash)
            enrichment = json.loads(cached)
            # Log cache hit for FinOps tracking
            from .llm.pool import _log_llm_call
            asyncio.ensure_future(_log_llm_call(
                self._pool,
                observation_id=msg.observation_id,
                campaign_id=None,
                service="cognitive",
                tier="cache_hit",
                provider="redis",
                model="cache",
                input_tokens=0, output_tokens=0, latency_ms=0,
                cache_hit=True, success=True, error=None,
                real_cost=0, imputed_cost=0,
            ))
            await self._update_observation(msg.observation_id, enrichment)
            await self._publish_completion(msg, success=True)
            return
```

- [ ] **Step 4: Log embedding calls**

In `_get_embedding()`, capture usage from the OpenAI response (around line 473-479):

```python
        if self._openai_embed_client is not None:
            for attempt in range(2):
                try:
                    t0 = time.monotonic()
                    resp = await asyncio.wait_for(
                        self._openai_embed_client.embeddings.create(
                            model="text-embedding-3-small",
                            input=text[:8000],
                        ),
                        timeout=15.0,
                    )
                    latency_ms = int((time.monotonic() - t0) * 1000)
                    usage = resp.usage
                    from .llm.pool import _log_llm_call
                    from .llm.pricing import calculate_costs
                    real, imputed = calculate_costs(
                        "openai/embedding", "text-embedding-3-small",
                        usage.prompt_tokens if usage else 0, 0,
                    )
                    asyncio.ensure_future(_log_llm_call(
                        self._pool,
                        observation_id=observation_id,
                        campaign_id=None,
                        service="cognitive",
                        tier="embedding",
                        provider="openai/embedding",
                        model="text-embedding-3-small",
                        input_tokens=usage.prompt_tokens if usage else 0,
                        output_tokens=0,
                        latency_ms=latency_ms,
                        cache_hit=False, success=True, error=None,
                        real_cost=real, imputed_cost=imputed,
                    ))
                    return resp.data[0].embedding
```

Add `import time` at top of file if not already present. Update `_get_embedding` signature to accept `observation_id`:

```python
    async def _get_embedding(self, text: str, observation_id: str | None = None) -> list[float] | None:
```

Update the call site in `_compute_embedding` (line ~456):

```python
            embedding = await self._get_embedding(text, observation_id=observation_id)
```

And `_compute_embedding` signature:

```python
    async def _compute_embedding(self, observation_id: str, text: str) -> None:
```

(signature already has observation_id, no change needed)

- [ ] **Step 5: Verify syntax**

```bash
python3 -c "import ast; ast.parse(open('services/cognitive-enrichment/src/cognitive_worker/worker.py').read()); print('OK')"
```

- [ ] **Step 6: Commit**

```bash
git add services/cognitive-enrichment/src/cognitive_worker/worker.py
git commit -m "feat(cognitive): wire LLM call tracking for enrichment, cache hits, and embeddings"
```

---

### Task 6: Track LLM calls in deep analysis worker

**Files:**

- Modify: `services/deep-analysis/src/deep_analysis/worker.py`

- [ ] **Step 1: Update `call_llm` to capture metrics**

Replace the `call_llm` function (lines 37-63):

````python
async def call_llm(prompt: str, db_pool=None, campaign_id: str | None = None) -> dict:
    """Call the LLM via Claude proxy with metrics tracking."""
    import time
    from openai import AsyncOpenAI

    client = AsyncOpenAI(
        api_key="not-needed",
        base_url=CLAUDE_PROXY_URL,
    )

    t0 = time.monotonic()
    try:
        response = await client.chat.completions.create(
            model=DEEP_MODEL,
            max_tokens=MAX_TOKENS,
            temperature=0.2,
            messages=[
                {"role": "system", "content": "You are a threat intelligence analyst. Respond only with valid JSON."},
                {"role": "user", "content": prompt},
            ],
            response_format={"type": "json_object"},
        )
        latency_ms = int((time.monotonic() - t0) * 1000)

        text = response.choices[0].message.content or "{}"
        if text.startswith("```"):
            text = text.split("\n", 1)[1] if "\n" in text else text[3:]
            if text.endswith("```"):
                text = text[:-3]

        # Log call metrics
        usage = response.usage
        if db_pool is not None:
            try:
                # Inline pricing (avoid cross-service imports)
                input_t = usage.prompt_tokens if usage else 0
                output_t = usage.completion_tokens if usage else 0
                imputed = input_t * 3.00 / 1_000_000 + output_t * 15.00 / 1_000_000  # sonnet-4 rates
                await db_pool.execute(
                    """INSERT INTO llm_calls
                       (campaign_id, service, tier, provider, model,
                        input_tokens, output_tokens, latency_ms,
                        cache_hit, success, real_cost_usd, imputed_cost_usd)
                       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)""",
                    campaign_id, "deep_analysis", "campaign_analysis",
                    "claude/sonnet-4", response.model or DEEP_MODEL,
                    input_t, output_t, latency_ms,
                    False, True, 0.0, imputed,
                )
            except Exception as exc:
                log.debug("llm_call_log_failed", error=str(exc))

        return json.loads(text)
    except Exception as exc:
        latency_ms = int((time.monotonic() - t0) * 1000)
        if db_pool is not None:
            try:
                await db_pool.execute(
                    """INSERT INTO llm_calls
                       (campaign_id, service, tier, provider, model,
                        input_tokens, output_tokens, latency_ms,
                        cache_hit, success, error, real_cost_usd, imputed_cost_usd)
                       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)""",
                    campaign_id, "deep_analysis", "campaign_analysis",
                    "claude/sonnet-4", DEEP_MODEL,
                    0, 0, latency_ms,
                    False, False, str(exc)[:500], 0.0, 0.0,
                )
            except Exception:
                pass
        raise
````

- [ ] **Step 2: Update call sites to pass db_pool and campaign_id**

Find all `await call_llm(prompt)` calls in the worker and update them to pass `db_pool=self._pool, campaign_id=campaign_id`. The exact call sites depend on the worker's analysis methods.

- [ ] **Step 3: Verify syntax**

```bash
python3 -c "import ast; ast.parse(open('services/deep-analysis/src/deep_analysis/worker.py').read()); print('OK')"
```

- [ ] **Step 4: Commit**

```bash
git add services/deep-analysis/src/deep_analysis/worker.py
git commit -m "feat(deep-analysis): track LLM call metrics for campaign analysis"
```

---

### Task 7: API endpoints — LLM stats

**Files:**

- Modify: `apps/api/src/app/modules/stats/stats.controller.ts`
- Modify: `apps/api/src/app/modules/stats/stats.repository.ts`

- [ ] **Step 1: Add repository methods**

Add to `stats.repository.ts` after the existing methods:

```typescript
const LLM_CACHE_TTL_MS = 30_000;

async getLlmSummary(period: string): Promise<any> {
  const interval = period === '24h' ? '24 hours' : period === '7d' ? '7 days' : '30 days';
  return this.cached(`llm-summary-${period}`, LLM_CACHE_TTL_MS, async () => {
    const result = await this.db.execute(sql`
      SELECT
        COUNT(*)::int                                          AS total_calls,
        COALESCE(SUM(input_tokens), 0)::bigint                AS total_input_tokens,
        COALESCE(SUM(output_tokens), 0)::bigint               AS total_output_tokens,
        COALESCE(SUM(total_tokens), 0)::bigint                AS total_tokens,
        ROUND(COALESCE(SUM(real_cost_usd), 0)::numeric, 4)    AS real_cost_usd,
        ROUND(COALESCE(SUM(imputed_cost_usd), 0)::numeric, 4) AS imputed_cost_usd,
        ROUND(COALESCE(SUM(imputed_cost_usd) - SUM(real_cost_usd), 0)::numeric, 4) AS savings_usd,
        ROUND(AVG(latency_ms))::int                            AS avg_latency_ms,
        COUNT(*) FILTER (WHERE cache_hit)::int                 AS cache_hits,
        COUNT(*) FILTER (WHERE NOT success)::int               AS errors,
        CASE WHEN COUNT(*) > 0
          THEN ROUND(COUNT(*) FILTER (WHERE cache_hit)::numeric / COUNT(*)::numeric * 100, 1)
          ELSE 0 END                                           AS cache_hit_pct
      FROM llm_calls
      WHERE created_at >= NOW() - ${sql.raw(`interval '${interval}'`)}
    `);
    return result.rows[0];
  });
}

async getLlmTimeseries(period: string): Promise<any[]> {
  const interval = period === '24h' ? '24 hours' : period === '7d' ? '7 days' : '30 days';
  const bucket = period === '24h' ? 'hour' : 'day';
  return this.cached(`llm-timeseries-${period}`, LLM_CACHE_TTL_MS, async () => {
    const result = await this.db.execute(sql`
      SELECT
        date_trunc(${sql.raw(`'${bucket}'`)}, created_at) AS bucket,
        COUNT(*)::int                                      AS calls,
        COALESCE(SUM(input_tokens), 0)::bigint             AS input_tokens,
        COALESCE(SUM(output_tokens), 0)::bigint            AS output_tokens,
        ROUND(COALESCE(SUM(real_cost_usd), 0)::numeric, 6) AS real_cost,
        ROUND(COALESCE(SUM(imputed_cost_usd), 0)::numeric, 6) AS imputed_cost,
        COUNT(*) FILTER (WHERE NOT success)::int           AS errors
      FROM llm_calls
      WHERE created_at >= NOW() - ${sql.raw(`interval '${interval}'`)}
      GROUP BY bucket ORDER BY bucket
    `);
    return result.rows;
  });
}

async getLlmByModel(period: string): Promise<any[]> {
  const interval = period === '24h' ? '24 hours' : period === '7d' ? '7 days' : '30 days';
  return this.cached(`llm-by-model-${period}`, LLM_CACHE_TTL_MS, async () => {
    const result = await this.db.execute(sql`
      SELECT
        provider, model,
        COUNT(*)::int                                          AS calls,
        COALESCE(SUM(input_tokens), 0)::bigint                AS input_tokens,
        COALESCE(SUM(output_tokens), 0)::bigint               AS output_tokens,
        ROUND(COALESCE(SUM(real_cost_usd), 0)::numeric, 6)    AS real_cost,
        ROUND(COALESCE(SUM(imputed_cost_usd), 0)::numeric, 6) AS imputed_cost,
        ROUND(AVG(latency_ms))::int                            AS avg_latency_ms,
        COUNT(*) FILTER (WHERE NOT success)::int               AS errors,
        CASE WHEN COUNT(*) > 0
          THEN ROUND(COUNT(*) FILTER (WHERE NOT success)::numeric / COUNT(*)::numeric * 100, 1)
          ELSE 0 END                                           AS error_rate_pct
      FROM llm_calls
      WHERE created_at >= NOW() - ${sql.raw(`interval '${interval}'`)}
      GROUP BY provider, model ORDER BY calls DESC
    `);
    return result.rows;
  });
}

async getLlmByTier(period: string): Promise<any[]> {
  const interval = period === '24h' ? '24 hours' : period === '7d' ? '7 days' : '30 days';
  return this.cached(`llm-by-tier-${period}`, LLM_CACHE_TTL_MS, async () => {
    const result = await this.db.execute(sql`
      SELECT
        tier,
        COUNT(*)::int                                          AS calls,
        COALESCE(SUM(total_tokens), 0)::bigint                AS total_tokens,
        ROUND(COALESCE(SUM(real_cost_usd), 0)::numeric, 6)    AS real_cost,
        ROUND(COALESCE(SUM(imputed_cost_usd), 0)::numeric, 6) AS imputed_cost
      FROM llm_calls
      WHERE created_at >= NOW() - ${sql.raw(`interval '${interval}'`)}
      GROUP BY tier ORDER BY calls DESC
    `);
    return result.rows;
  });
}
```

Also update `refreshMaterializedViews()` to include the new view:

```typescript
  async refreshMaterializedViews(): Promise<void> {
    await this.db.execute(sql`REFRESH MATERIALIZED VIEW CONCURRENTLY mv_throughput_hourly`);
    await this.db.execute(sql`REFRESH MATERIALIZED VIEW CONCURRENTLY mv_score_distribution`);
    await this.db.execute(sql`REFRESH MATERIALIZED VIEW CONCURRENTLY mv_llm_daily_costs`);
    await this.invalidate('throughput');
    await this.invalidate('score-distribution');
  }
```

- [ ] **Step 2: Add controller endpoints**

Add to `stats.controller.ts`:

```typescript
import { Controller, Get, Query } from '@nestjs/common';

// ... existing endpoints ...

  @Get('llm/summary')
  getLlmSummary(@Query('period') period = '24h') {
    return this.repo.getLlmSummary(period);
  }

  @Get('llm/timeseries')
  getLlmTimeseries(@Query('period') period = '24h') {
    return this.repo.getLlmTimeseries(period);
  }

  @Get('llm/by-model')
  getLlmByModel(@Query('period') period = '24h') {
    return this.repo.getLlmByModel(period);
  }

  @Get('llm/by-tier')
  getLlmByTier(@Query('period') period = '24h') {
    return this.repo.getLlmByTier(period);
  }
```

- [ ] **Step 3: Verify build**

```bash
cd apps/api && npx tsc --noEmit 2>&1 | grep -i "stats" | head -10
```

- [ ] **Step 4: Commit**

```bash
git add apps/api/src/app/modules/stats/stats.controller.ts \
      apps/api/src/app/modules/stats/stats.repository.ts
git commit -m "feat(api): add LLM FinOps stats endpoints"
```

---

### Task 8: Dashboard hooks for LLM stats

**Files:**

- Create: `apps/dashboard/src/features/llm-finops/hooks/useLlmStats.ts`

- [ ] **Step 1: Create hooks**

```typescript
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/shared/api/api.client';

export interface LlmSummary {
  total_calls: number;
  total_input_tokens: number;
  total_output_tokens: number;
  total_tokens: number;
  real_cost_usd: number;
  imputed_cost_usd: number;
  savings_usd: number;
  avg_latency_ms: number;
  cache_hits: number;
  errors: number;
  cache_hit_pct: number;
}

export interface LlmTimeseriesPoint {
  bucket: string;
  calls: number;
  input_tokens: number;
  output_tokens: number;
  real_cost: number;
  imputed_cost: number;
  errors: number;
}

export interface LlmModelStats {
  provider: string;
  model: string;
  calls: number;
  input_tokens: number;
  output_tokens: number;
  real_cost: number;
  imputed_cost: number;
  avg_latency_ms: number;
  errors: number;
  error_rate_pct: number;
}

export interface LlmTierStats {
  tier: string;
  calls: number;
  total_tokens: number;
  real_cost: number;
  imputed_cost: number;
}

export function useLlmSummary(period = '24h') {
  return useQuery<LlmSummary>({
    queryKey: ['stats', 'llm', 'summary', period],
    queryFn: () => apiClient<LlmSummary>(`/stats/llm/summary?period=${period}`),
    staleTime: 30_000,
  });
}

export function useLlmTimeseries(period = '24h') {
  return useQuery<LlmTimeseriesPoint[]>({
    queryKey: ['stats', 'llm', 'timeseries', period],
    queryFn: () => apiClient<LlmTimeseriesPoint[]>(`/stats/llm/timeseries?period=${period}`),
    staleTime: 30_000,
  });
}

export function useLlmByModel(period = '24h') {
  return useQuery<LlmModelStats[]>({
    queryKey: ['stats', 'llm', 'by-model', period],
    queryFn: () => apiClient<LlmModelStats[]>(`/stats/llm/by-model?period=${period}`),
    staleTime: 30_000,
  });
}

export function useLlmByTier(period = '24h') {
  return useQuery<LlmTierStats[]>({
    queryKey: ['stats', 'llm', 'by-tier', period],
    queryFn: () => apiClient<LlmTierStats[]>(`/stats/llm/by-tier?period=${period}`),
    staleTime: 30_000,
  });
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/dashboard/src/features/llm-finops/hooks/useLlmStats.ts
git commit -m "feat(dashboard): add React Query hooks for LLM FinOps data"
```

---

### Task 9: Dashboard widgets — KPI cards

**Files:**

- Create: `apps/dashboard/src/features/llm-finops/LlmCostKpi.tsx`
- Create: `apps/dashboard/src/features/llm-finops/LlmTokenKpi.tsx`
- Create: `apps/dashboard/src/features/llm-finops/LlmCacheKpi.tsx`

- [ ] **Step 1: Create LlmCostKpi**

```tsx
'use client';

import { useLlmSummary } from './hooks/useLlmStats';

function fmt(n: number): string {
  if (n >= 1000) return `$${(n / 1000).toFixed(1)}K`;
  if (n >= 1) return `$${n.toFixed(2)}`;
  return `$${n.toFixed(4)}`;
}

export function LlmCostKpi({ period = '24h' }: { period?: string }) {
  const { data, isLoading } = useLlmSummary(period);

  if (isLoading || !data) {
    return (
      <div className="grid grid-cols-3 gap-3">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="rounded-lg bg-[var(--bg-card)] border border-[var(--border-primary)] p-4 animate-pulse h-20"
          />
        ))}
      </div>
    );
  }

  const savingsPct =
    data.imputed_cost_usd > 0 ? ((data.savings_usd / data.imputed_cost_usd) * 100).toFixed(0) : '0';

  return (
    <div className="grid grid-cols-3 gap-3">
      <div className="rounded-lg bg-[var(--bg-card)] border border-[var(--border-primary)] p-4">
        <p className="text-[10px] font-semibold tracking-widest text-[var(--text-muted)] uppercase">
          Real Spend
        </p>
        <p className="text-xl font-bold font-mono text-[var(--accent-danger)]">
          {fmt(data.real_cost_usd)}
        </p>
        <p className="text-[10px] text-[var(--text-muted)]">OpenAI fallback only</p>
      </div>
      <div className="rounded-lg bg-[var(--bg-card)] border border-[var(--border-primary)] p-4">
        <p className="text-[10px] font-semibold tracking-widest text-[var(--text-muted)] uppercase">
          Imputed Cost
        </p>
        <p className="text-xl font-bold font-mono text-[var(--text-secondary)]">
          {fmt(data.imputed_cost_usd)}
        </p>
        <p className="text-[10px] text-[var(--text-muted)]">At API rates</p>
      </div>
      <div className="rounded-lg bg-[var(--bg-card)] border border-[var(--border-primary)] p-4">
        <p className="text-[10px] font-semibold tracking-widest text-[var(--text-muted)] uppercase">
          Max Savings
        </p>
        <p className="text-xl font-bold font-mono text-[var(--accent-success)]">
          {fmt(data.savings_usd)}
        </p>
        <p className="text-[10px] text-[var(--accent-success)]">{savingsPct}% saved</p>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Create LlmTokenKpi**

```tsx
'use client';

import { useLlmSummary } from './hooks/useLlmStats';

function fmtTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

export function LlmTokenKpi({ period = '24h' }: { period?: string }) {
  const { data, isLoading } = useLlmSummary(period);

  if (isLoading || !data) {
    return (
      <div className="grid grid-cols-3 gap-3">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="rounded-lg bg-[var(--bg-card)] border border-[var(--border-primary)] p-4 animate-pulse h-20"
          />
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-3 gap-3">
      <div className="rounded-lg bg-[var(--bg-card)] border border-[var(--border-primary)] p-4">
        <p className="text-[10px] font-semibold tracking-widest text-[var(--text-muted)] uppercase">
          Total Tokens
        </p>
        <p className="text-xl font-bold font-mono text-[var(--text-primary)]">
          {fmtTokens(data.total_tokens)}
        </p>
        <p className="text-[10px] text-[var(--text-muted)]">{data.total_calls} calls</p>
      </div>
      <div className="rounded-lg bg-[var(--bg-card)] border border-[var(--border-primary)] p-4">
        <p className="text-[10px] font-semibold tracking-widest text-[var(--text-muted)] uppercase">
          Input
        </p>
        <p className="text-xl font-bold font-mono text-[var(--accent-primary)]">
          {fmtTokens(data.total_input_tokens)}
        </p>
      </div>
      <div className="rounded-lg bg-[var(--bg-card)] border border-[var(--border-primary)] p-4">
        <p className="text-[10px] font-semibold tracking-widest text-[var(--text-muted)] uppercase">
          Output
        </p>
        <p className="text-xl font-bold font-mono text-[var(--accent-warning)]">
          {fmtTokens(data.total_output_tokens)}
        </p>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Create LlmCacheKpi**

```tsx
'use client';

import { useLlmSummary } from './hooks/useLlmStats';

export function LlmCacheKpi({ period = '24h' }: { period?: string }) {
  const { data, isLoading } = useLlmSummary(period);

  if (isLoading || !data) {
    return (
      <div className="grid grid-cols-3 gap-3">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="rounded-lg bg-[var(--bg-card)] border border-[var(--border-primary)] p-4 animate-pulse h-20"
          />
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-3 gap-3">
      <div className="rounded-lg bg-[var(--bg-card)] border border-[var(--border-primary)] p-4">
        <p className="text-[10px] font-semibold tracking-widest text-[var(--text-muted)] uppercase">
          Cache Hit Rate
        </p>
        <p className="text-xl font-bold font-mono text-[var(--accent-success)]">
          {data.cache_hit_pct}%
        </p>
      </div>
      <div className="rounded-lg bg-[var(--bg-card)] border border-[var(--border-primary)] p-4">
        <p className="text-[10px] font-semibold tracking-widest text-[var(--text-muted)] uppercase">
          Avg Latency
        </p>
        <p className="text-xl font-bold font-mono text-[var(--text-primary)]">
          {data.avg_latency_ms}ms
        </p>
      </div>
      <div className="rounded-lg bg-[var(--bg-card)] border border-[var(--border-primary)] p-4">
        <p className="text-[10px] font-semibold tracking-widest text-[var(--text-muted)] uppercase">
          Errors
        </p>
        <p className="text-xl font-bold font-mono text-[var(--accent-danger)]">{data.errors}</p>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Commit**

```bash
git add apps/dashboard/src/features/llm-finops/
git commit -m "feat(dashboard): add LLM FinOps KPI card widgets"
```

---

### Task 10: Dashboard widgets — charts

**Files:**

- Create: `apps/dashboard/src/features/llm-finops/LlmCostTimeline.tsx`
- Create: `apps/dashboard/src/features/llm-finops/LlmModelDistribution.tsx`
- Create: `apps/dashboard/src/features/llm-finops/LlmModelPerformance.tsx`
- Create: `apps/dashboard/src/features/llm-finops/LlmCostByTier.tsx`

- [ ] **Step 1: Create LlmCostTimeline (line chart)**

```tsx
'use client';

import { useMemo } from 'react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { useLlmTimeseries } from './hooks/useLlmStats';

export function LlmCostTimeline({ period = '24h' }: { period?: string }) {
  const { data, isLoading } = useLlmTimeseries(period);

  const chartData = useMemo(() => {
    if (!data) return [];
    return data.map((d) => ({
      time: new Date(d.bucket).toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        ...(period === '24h' ? { hour: '2-digit', minute: '2-digit' } : {}),
      }),
      real: Number(d.real_cost),
      imputed: Number(d.imputed_cost),
    }));
  }, [data, period]);

  if (isLoading) {
    return <div className="h-64 bg-[var(--bg-card)] rounded-lg animate-pulse" />;
  }

  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={chartData}>
          <XAxis dataKey="time" tick={{ fill: 'var(--text-muted)', fontSize: 10 }} />
          <YAxis
            tick={{ fill: 'var(--text-muted)', fontSize: 10 }}
            tickFormatter={(v) => `$${v}`}
          />
          <Tooltip
            contentStyle={{
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-primary)',
              borderRadius: 8,
            }}
            labelStyle={{ color: 'var(--text-primary)' }}
            formatter={(v: number) => [`$${v.toFixed(4)}`, '']}
          />
          <Legend />
          <Line
            type="monotone"
            dataKey="imputed"
            stroke="var(--text-muted)"
            strokeWidth={1.5}
            dot={false}
            name="Imputed"
          />
          <Line
            type="monotone"
            dataKey="real"
            stroke="var(--accent-danger)"
            strokeWidth={2}
            dot={false}
            name="Real Spend"
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
```

- [ ] **Step 2: Create LlmModelDistribution (donut chart)**

```tsx
'use client';

import { useMemo } from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from 'recharts';
import { useLlmByModel } from './hooks/useLlmStats';

const COLORS = ['#06b6d4', '#3b82f6', '#22c55e', '#f59e0b', '#ef4444', '#8b5cf6'];

export function LlmModelDistribution({ period = '24h' }: { period?: string }) {
  const { data, isLoading } = useLlmByModel(period);

  const chartData = useMemo(() => {
    if (!data) return [];
    return data.map((d) => ({ name: d.model, value: d.calls }));
  }, [data]);

  if (isLoading) {
    return <div className="h-64 bg-[var(--bg-card)] rounded-lg animate-pulse" />;
  }

  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={chartData}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="50%"
            innerRadius="55%"
            outerRadius="80%"
          >
            {chartData.map((_, i) => (
              <Cell key={i} fill={COLORS[i % COLORS.length]} />
            ))}
          </Pie>
          <Tooltip
            contentStyle={{
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-primary)',
              borderRadius: 8,
            }}
          />
          <Legend
            formatter={(v) => (
              <span style={{ color: 'var(--text-secondary)', fontSize: 11 }}>{v}</span>
            )}
          />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
```

- [ ] **Step 3: Create LlmModelPerformance (table)**

```tsx
'use client';

import { useLlmByModel } from './hooks/useLlmStats';

function fmtCost(n: number): string {
  if (n >= 1) return `$${n.toFixed(2)}`;
  if (n > 0) return `$${n.toFixed(4)}`;
  return '$0';
}

export function LlmModelPerformance({ period = '24h' }: { period?: string }) {
  const { data, isLoading } = useLlmByModel(period);

  if (isLoading) {
    return <div className="h-48 bg-[var(--bg-card)] rounded-lg animate-pulse" />;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="border-b border-[var(--border-primary)]">
            <th className="text-left py-2 px-2 text-[var(--text-muted)] font-medium">Model</th>
            <th className="text-right py-2 px-2 text-[var(--text-muted)] font-medium">Calls</th>
            <th className="text-right py-2 px-2 text-[var(--text-muted)] font-medium">Latency</th>
            <th className="text-right py-2 px-2 text-[var(--text-muted)] font-medium">Errors</th>
            <th className="text-right py-2 px-2 text-[var(--text-muted)] font-medium">Real Cost</th>
            <th className="text-right py-2 px-2 text-[var(--text-muted)] font-medium">Imputed</th>
          </tr>
        </thead>
        <tbody>
          {(data || []).map((row) => (
            <tr
              key={`${row.provider}-${row.model}`}
              className="border-b border-[var(--border-primary)]/30 hover:bg-[var(--bg-card-hover)]"
            >
              <td className="py-1.5 px-2 text-[var(--text-primary)] font-mono">{row.provider}</td>
              <td className="py-1.5 px-2 text-right text-[var(--text-secondary)] font-mono">
                {row.calls}
              </td>
              <td className="py-1.5 px-2 text-right text-[var(--text-secondary)] font-mono">
                {row.avg_latency_ms}ms
              </td>
              <td className="py-1.5 px-2 text-right font-mono">
                <span
                  className={
                    row.error_rate_pct > 5
                      ? 'text-[var(--accent-danger)]'
                      : 'text-[var(--text-muted)]'
                  }
                >
                  {row.error_rate_pct}%
                </span>
              </td>
              <td className="py-1.5 px-2 text-right text-[var(--accent-danger)] font-mono">
                {fmtCost(Number(row.real_cost))}
              </td>
              <td className="py-1.5 px-2 text-right text-[var(--text-muted)] font-mono">
                {fmtCost(Number(row.imputed_cost))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
```

- [ ] **Step 4: Create LlmCostByTier (stacked bar)**

```tsx
'use client';

import { useMemo } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { useLlmByTier } from './hooks/useLlmStats';

export function LlmCostByTier({ period = '24h' }: { period?: string }) {
  const { data, isLoading } = useLlmByTier(period);

  const chartData = useMemo(() => {
    if (!data) return [];
    return data.map((d) => ({
      tier: d.tier,
      real: Number(d.real_cost),
      imputed: Number(d.imputed_cost),
    }));
  }, [data]);

  if (isLoading) {
    return <div className="h-48 bg-[var(--bg-card)] rounded-lg animate-pulse" />;
  }

  return (
    <div className="h-48">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData}>
          <XAxis dataKey="tier" tick={{ fill: 'var(--text-muted)', fontSize: 10 }} />
          <YAxis
            tick={{ fill: 'var(--text-muted)', fontSize: 10 }}
            tickFormatter={(v) => `$${v}`}
          />
          <Tooltip
            contentStyle={{
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-primary)',
              borderRadius: 8,
            }}
          />
          <Bar dataKey="imputed" fill="var(--text-muted)" name="Imputed" radius={[4, 4, 0, 0]} />
          <Bar dataKey="real" fill="var(--accent-danger)" name="Real" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
```

- [ ] **Step 5: Commit**

```bash
git add apps/dashboard/src/features/llm-finops/
git commit -m "feat(dashboard): add LLM FinOps chart widgets"
```

---

### Task 11: Register widgets in the panel system

**Files:**

- Modify: `apps/dashboard/src/app/page.tsx`
- Modify: `apps/dashboard/src/features/home/home.workspace.ts`

- [ ] **Step 1: Add imports and panel components to page.tsx**

Add imports at the top of `page.tsx`:

```tsx
import { LlmCostKpi } from '@/features/llm-finops/LlmCostKpi';
import { LlmTokenKpi } from '@/features/llm-finops/LlmTokenKpi';
import { LlmCacheKpi } from '@/features/llm-finops/LlmCacheKpi';
import { LlmCostTimeline } from '@/features/llm-finops/LlmCostTimeline';
import { LlmModelDistribution } from '@/features/llm-finops/LlmModelDistribution';
import { LlmModelPerformance } from '@/features/llm-finops/LlmModelPerformance';
import { LlmCostByTier } from '@/features/llm-finops/LlmCostByTier';
```

Add to the `panelComponents` record:

```tsx
  'llm-cost-kpi': () => <PanelShell><LlmCostKpi /></PanelShell>,
  'llm-token-kpi': () => <PanelShell><LlmTokenKpi /></PanelShell>,
  'llm-cache-kpi': () => <PanelShell><LlmCacheKpi /></PanelShell>,
  'llm-cost-timeline': () => <PanelShell><LlmCostTimeline /></PanelShell>,
  'llm-model-distribution': () => <PanelShell><LlmModelDistribution /></PanelShell>,
  'llm-model-performance': () => <PanelShell><LlmModelPerformance /></PanelShell>,
  'llm-cost-by-tier': () => <PanelShell><LlmCostByTier /></PanelShell>,
```

- [ ] **Step 2: Add panel definitions to home.workspace.ts**

Add to the `HOME_PANELS` array:

```typescript
  {
    id: 'llm-cost-kpi',
    title: 'LLM Cost Overview',
    description: 'Real spend vs imputed cost and Max subscription savings',
    category: 'FinOps',
    icon: 'M12 6v12m-3-2.818.879.659 1.171-1.171.879-.659M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  },
  {
    id: 'llm-token-kpi',
    title: 'Token Usage',
    description: 'Total token consumption across all LLM providers',
    category: 'FinOps',
    icon: 'M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343',
  },
  {
    id: 'llm-cache-kpi',
    title: 'Cache & Latency',
    description: 'Cache hit rate, average latency, and error count',
    category: 'FinOps',
    icon: 'M13 10V3L4 14h7v7l9-11h-7z',
  },
  {
    id: 'llm-cost-timeline',
    title: 'LLM Cost Timeline',
    description: 'Real vs imputed costs over time',
    category: 'FinOps',
    icon: 'M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75z',
  },
  {
    id: 'llm-model-distribution',
    title: 'Model Distribution',
    description: 'LLM call distribution by model',
    category: 'FinOps',
    icon: 'M10.5 6a7.5 7.5 0 107.5 7.5h-7.5V6z',
  },
  {
    id: 'llm-model-performance',
    title: 'Model Performance',
    description: 'Per-model metrics: calls, latency, errors, cost',
    category: 'FinOps',
    icon: 'M3.75 12h16.5m-16.5 3.75h16.5M3.75 19.5h16.5M5.625 4.5h12.75',
  },
  {
    id: 'llm-cost-by-tier',
    title: 'Cost by Tier',
    description: 'Cost breakdown: triage vs full vs embedding',
    category: 'FinOps',
    icon: 'M3 4.5h14.25M3 9h9.75M3 13.5h5.25m5.25-.75L17.25 9m0 0L21 12.75M17.25 9v12',
  },
```

- [ ] **Step 3: Verify build**

```bash
cd apps/dashboard && npx tsc --noEmit 2>&1 | grep -i "llm-finops\|LlmCost\|LlmToken\|LlmCache\|LlmModel" | head -10
```

- [ ] **Step 4: Commit**

```bash
git add apps/dashboard/src/app/page.tsx apps/dashboard/src/features/home/home.workspace.ts
git commit -m "feat(dashboard): register LLM FinOps widgets in panel system"
```

---

### Task 12: Update tests

**Files:**

- Modify: `services/cognitive-enrichment/tests/test_openai_provider.py`

- [ ] **Step 1: Update test fake provider to return LLMResult**

In `test_openai_provider.py`, update `_FakeProvider`:

```python
from cognitive_worker.llm.pricing import LLMResult

class _FakeProvider(LLMProvider):
    """Minimal provider for unit tests."""

    def __init__(self, name: str) -> None:
        self._name = name

    @property
    def name(self) -> str:
        return self._name

    async def complete(
        self,
        messages: list[dict],
        max_tokens: int = 1024,
        temperature: float = 0.1,
        json_mode: bool = True,
    ) -> LLMResult:
        return LLMResult(text="{}", input_tokens=10, output_tokens=5, model="fake")

    async def close(self) -> None:
        pass
```

- [ ] **Step 2: Add pricing tests**

Add a new test class:

```python
from cognitive_worker.llm.pricing import calculate_costs, FLAT_RATE_PROVIDERS

class TestPricing:
    def test_flat_rate_provider_zero_real_cost(self) -> None:
        real, imputed = calculate_costs("claude/sonnet-4", "claude-sonnet-4", 1000, 500)
        assert real == 0.0
        assert imputed > 0

    def test_openai_real_cost_equals_imputed(self) -> None:
        real, imputed = calculate_costs("openai/gpt-4.1-nano", "gpt-4.1-nano", 1000, 500)
        assert real == imputed
        assert real > 0

    def test_unknown_model_zero_cost(self) -> None:
        real, imputed = calculate_costs("unknown/model", "unknown", 1000, 500)
        assert real == 0.0
        assert imputed == 0.0
```

- [ ] **Step 3: Verify syntax**

```bash
python3 -c "import ast; ast.parse(open('services/cognitive-enrichment/tests/test_openai_provider.py').read()); print('OK')"
```

- [ ] **Step 4: Commit**

```bash
git add services/cognitive-enrichment/tests/test_openai_provider.py
git commit -m "test(llm): update tests for LLMResult and add pricing tests"
```
