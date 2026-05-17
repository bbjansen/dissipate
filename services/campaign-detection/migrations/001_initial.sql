-- Campaign Detection service test schema
-- These are service-internal tables for the campaign-detection Python service.
-- They are separate from the production drizzle schema but live in the same
-- test database under the same schema for simplicity during integration tests.

-- Observation table (simplified — the production schema is a TimescaleDB hypertable
-- with additional required columns; this is only for campaign-detection unit tests).
CREATE TABLE IF NOT EXISTS cd_observations (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    platform_author_id TEXT NOT NULL,
    text_hash   TEXT,
    observed_at TIMESTAMPTZ NOT NULL,
    platform    TEXT NOT NULL,
    trust_weight FLOAT NOT NULL DEFAULT 1.0,
    urls        TEXT[] DEFAULT '{}',
    reply_to_id TEXT,
    deleted_at  TIMESTAMPTZ
);

-- Campaign table (service-internal: includes candidate state and merge tracking).
CREATE TABLE IF NOT EXISTS cd_campaigns (
    id                     UUID PRIMARY KEY,
    slug                   TEXT NOT NULL UNIQUE,
    state                  TEXT NOT NULL DEFAULT 'candidate',
    member_account_ids     TEXT[] DEFAULT '{}',
    member_count           INT NOT NULL DEFAULT 0,
    confidence_score       NUMERIC(5,4) NOT NULL DEFAULT 0,
    layer1_score           NUMERIC(5,4),
    layer2_score           NUMERIC(5,4),
    layer3_score           NUMERIC(5,4),
    confidence_structural  NUMERIC(5,4),
    confidence_temporal    NUMERIC(5,4),
    confidence_content     NUMERIC(5,4),
    confidence_behavioral  NUMERIC(5,4),
    coordination_types     TEXT[] DEFAULT '{}',
    platforms              TEXT[] DEFAULT '{}',
    signal_flags           JSONB DEFAULT '[]',
    detection_model_version TEXT NOT NULL,
    analyst_id             TEXT,
    weighted_vote_result   NUMERIC(5,4),
    panel_diversity_score  NUMERIC(5,4),
    first_seen             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_seen              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    state_changed_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
