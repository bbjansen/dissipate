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
