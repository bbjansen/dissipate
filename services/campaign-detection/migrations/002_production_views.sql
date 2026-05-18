-- Production views that alias production tables to the cd_ names
-- the campaign-detection engine expects. This lets the engine run
-- unchanged against the real schema.

-- cd_observations: view over the production observations table
-- with only the columns the detection engine needs
CREATE OR REPLACE VIEW cd_observations AS
SELECT
    observation_id AS id,
    platform_author_id,
    text_hash,
    observed_at,
    platform::text AS platform,
    1.0::float AS trust_weight,
    urls,
    reply_to_id,
    deleted_at
FROM observations;

-- cd_campaigns: the engine's internal staging table for candidates.
-- When a candidate is promoted to 'detected', a trigger copies it
-- to the production campaigns table for the dashboard.
CREATE TABLE IF NOT EXISTS cd_campaigns (
    id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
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
    detection_model_version TEXT NOT NULL DEFAULT 'unknown',
    analyst_id             TEXT,
    weighted_vote_result   NUMERIC(5,4),
    panel_diversity_score  NUMERIC(5,4),
    first_seen             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_seen              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    state_changed_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cd_campaigns_state ON cd_campaigns(state);
CREATE INDEX IF NOT EXISTS idx_cd_campaigns_confidence ON cd_campaigns(confidence_score);

-- Trigger: when a cd_campaign transitions to 'detected', insert into
-- the production campaigns table so the dashboard can see it.
CREATE OR REPLACE FUNCTION sync_detected_campaign() RETURNS trigger AS $$
BEGIN
    IF NEW.state = 'detected' AND (OLD.state IS NULL OR OLD.state = 'candidate') THEN
        INSERT INTO campaigns (
            campaign_id, slug, status,
            first_activity_at, last_activity_at,
            account_count, platforms, coordination_types,
            coordination_score,
            confidence_structural, confidence_temporal,
            confidence_content, confidence_behavioral,
            detected_by
        ) VALUES (
            NEW.id, NEW.slug, 'detected',
            NEW.first_seen, NEW.last_seen,
            NEW.member_count, NEW.platforms::platform_type[], NEW.coordination_types::edge_type[],
            NEW.confidence_score,
            NEW.confidence_structural, NEW.confidence_temporal,
            NEW.confidence_content, NEW.confidence_behavioral,
            'campaign-detection'
        )
        ON CONFLICT (campaign_id) DO UPDATE SET
            status = 'detected',
            account_count = EXCLUDED.account_count,
            coordination_score = EXCLUDED.coordination_score,
            confidence_structural = EXCLUDED.confidence_structural,
            confidence_temporal = EXCLUDED.confidence_temporal,
            confidence_content = EXCLUDED.confidence_content,
            confidence_behavioral = EXCLUDED.confidence_behavioral,
            updated_at = NOW();
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sync_detected_campaign ON cd_campaigns;
CREATE TRIGGER trg_sync_detected_campaign
    AFTER INSERT OR UPDATE OF state ON cd_campaigns
    FOR EACH ROW
    EXECUTE FUNCTION sync_detected_campaign();
