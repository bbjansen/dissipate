-- infra/docker-compose/init/postgres/01-init.sql

-- Extensions: must be created before any tables that use them
CREATE EXTENSION IF NOT EXISTS timescaledb;
CREATE EXTENSION IF NOT EXISTS vector;

-- ============================================================
-- Observations hypertable
-- Primary ingestion table for pseudonymized feed observations
-- Chunk interval: 7 days (per ADR-002)
-- compress_after: 14 days (>= 2x chunk interval, per ADR-002 critical rule)
-- ============================================================
CREATE TABLE IF NOT EXISTS observations (
    id              BIGSERIAL,
    occurred_at     TIMESTAMPTZ        NOT NULL,
    platform        TEXT               NOT NULL,
    collector_id    TEXT               NOT NULL,  -- HMAC-pseudonymized
    content_hash    TEXT               NOT NULL,  -- HMAC of raw content
    trust_score     DOUBLE PRECISION,
    dp_epsilon      DOUBLE PRECISION,             -- NOT NULL enforced at Growth stage
    embedding       VECTOR(1536),                 -- DP-noised text embedding
    raw_features    JSONB,
    PRIMARY KEY (id, occurred_at)
);

SELECT create_hypertable(
    'observations',
    'occurred_at',
    chunk_time_interval => INTERVAL '7 days',
    if_not_exists => TRUE
);

-- Stage 2 (Growth) only -- uncomment when enabling compression:
-- SELECT add_compression_policy('observations', INTERVAL '14 days');

-- ============================================================
-- Events hypertable (append-only audit log)
-- Chunk interval: 1 day (per ADR-002)
-- compress_after: 2 days (>= 2x chunk interval, per ADR-002 critical rule)
-- ============================================================
CREATE TABLE IF NOT EXISTS events (
    id              BIGSERIAL,
    occurred_at     TIMESTAMPTZ   NOT NULL,
    event_type      TEXT          NOT NULL,
    payload         JSONB,
    trace_id        TEXT,
    PRIMARY KEY (id, occurred_at)
);

SELECT create_hypertable(
    'events',
    'occurred_at',
    chunk_time_interval => INTERVAL '1 day',
    if_not_exists => TRUE
);

-- Stage 2 (Growth) only -- uncomment when enabling compression:
-- SELECT add_compression_policy('events', INTERVAL '2 days');

-- ============================================================
-- Author embeddings (pgvector ANN store -- ADR-003)
-- Separate from hypertables; migrates to Qdrant at 10M rows
-- ============================================================
CREATE TABLE IF NOT EXISTS author_embeddings (
    id              BIGSERIAL     PRIMARY KEY,
    author_id       TEXT          NOT NULL UNIQUE,  -- HMAC-pseudonymized
    platform        TEXT          NOT NULL,
    embedding       VECTOR(1536)  NOT NULL,
    dp_epsilon      DOUBLE PRECISION NOT NULL,
    updated_at      TIMESTAMPTZ   NOT NULL DEFAULT now()
);

-- HNSW index for ANN search (cosine distance)
CREATE INDEX IF NOT EXISTS author_embeddings_hnsw
    ON author_embeddings USING hnsw (embedding vector_cosine_ops);

-- ============================================================
-- Database roles for each service (connection pool users)
-- ============================================================
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'dissipate_ingest') THEN
        CREATE ROLE dissipate_ingest LOGIN PASSWORD 'dev_ingest_password';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'dissipate_worker') THEN
        CREATE ROLE dissipate_worker LOGIN PASSWORD 'dev_worker_password';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'dissipate_api') THEN
        CREATE ROLE dissipate_api LOGIN PASSWORD 'dev_api_password';
    END IF;
END
$$;

GRANT INSERT, SELECT ON observations TO dissipate_ingest;
GRANT INSERT, SELECT ON events TO dissipate_ingest;
GRANT SELECT, INSERT, UPDATE ON observations TO dissipate_worker;
GRANT SELECT, INSERT, UPDATE ON author_embeddings TO dissipate_worker;
GRANT SELECT ON observations, events, author_embeddings TO dissipate_api;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO dissipate_ingest, dissipate_worker, dissipate_api;
