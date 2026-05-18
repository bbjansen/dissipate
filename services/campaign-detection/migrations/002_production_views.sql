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
    text_excerpt,
    observed_at,
    platform::text AS platform,
    1.0::float AS trust_weight,
    urls,
    hashtags,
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
DECLARE
    _platforms     platform_type[];
    _coord_types   edge_type[];
    _obs_count     int;
    _edge_count    int;
    _name          text;
    _first_at      timestamptz;
    _last_at       timestamptz;
BEGIN
    IF NEW.state = 'detected' AND (OLD.state IS NULL OR OLD.state = 'candidate') THEN
        -- Compute stats from member accounts' real observation/edge data
        SELECT
            COALESCE(ARRAY(SELECT DISTINCT a.platform FROM accounts a WHERE a.platform_author_id = ANY(NEW.member_account_ids)), '{}'),
            COALESCE((SELECT sum(a.observation_count) FROM accounts a WHERE a.platform_author_id = ANY(NEW.member_account_ids)), 0),
            COALESCE((SELECT count(*) FROM edges e
                WHERE e.source_platform_author_id = ANY(NEW.member_account_ids)
                  AND e.target_platform_author_id = ANY(NEW.member_account_ids)), 0),
            COALESCE((SELECT ARRAY(SELECT DISTINCT e.edge_type FROM edges e
                WHERE e.source_platform_author_id = ANY(NEW.member_account_ids)
                  AND e.target_platform_author_id = ANY(NEW.member_account_ids))), '{}'),
            COALESCE((SELECT min(a.first_seen_at) FROM accounts a WHERE a.platform_author_id = ANY(NEW.member_account_ids)), NEW.first_seen),
            COALESCE((SELECT max(a.last_seen_at) FROM accounts a WHERE a.platform_author_id = ANY(NEW.member_account_ids)), NEW.last_seen)
        INTO _platforms, _obs_count, _edge_count, _coord_types, _first_at, _last_at;

        _name := 'CIB-' || upper(left(NEW.slug, 8)) || ' (' || NEW.member_count || ' accounts)';

        INSERT INTO campaigns (
            campaign_id, slug, name, status,
            first_activity_at, last_activity_at,
            account_count, observation_count, edge_count,
            platform_count, platforms, coordination_types,
            coordination_score,
            confidence_structural, confidence_temporal,
            confidence_content, confidence_behavioral,
            signal_flags,
            detected_by
        ) VALUES (
            NEW.id, NEW.slug, _name, 'detected',
            _first_at, _last_at,
            NEW.member_count, _obs_count, _edge_count,
            array_length(_platforms, 1), _platforms, _coord_types,
            NEW.confidence_score,
            COALESCE(NEW.confidence_structural, NEW.layer2_score),
            NEW.confidence_temporal,
            NEW.confidence_content,
            NEW.confidence_behavioral,
            COALESCE(NEW.signal_flags, '[]'::jsonb),
            'campaign-detection'
        )
        ON CONFLICT (campaign_id) DO UPDATE SET
            name = EXCLUDED.name,
            status = 'detected',
            account_count = EXCLUDED.account_count,
            observation_count = EXCLUDED.observation_count,
            edge_count = EXCLUDED.edge_count,
            platforms = EXCLUDED.platforms,
            platform_count = EXCLUDED.platform_count,
            coordination_types = EXCLUDED.coordination_types,
            coordination_score = EXCLUDED.coordination_score,
            confidence_structural = EXCLUDED.confidence_structural,
            confidence_temporal = EXCLUDED.confidence_temporal,
            confidence_content = EXCLUDED.confidence_content,
            confidence_behavioral = EXCLUDED.confidence_behavioral,
            signal_flags = EXCLUDED.signal_flags,
            updated_at = NOW();

        -- Link member accounts' observations to this campaign
        INSERT INTO campaign_observations (campaign_id, observation_id, observed_at)
        SELECT NEW.id, o.observation_id, o.observed_at
        FROM observations o
        WHERE o.platform_author_id = ANY(NEW.member_account_ids)
          AND o.deleted_at IS NULL
        ON CONFLICT (campaign_id, observation_id) DO NOTHING;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sync_detected_campaign ON cd_campaigns;
CREATE TRIGGER trg_sync_detected_campaign
    AFTER INSERT OR UPDATE OF state ON cd_campaigns
    FOR EACH ROW
    EXECUTE FUNCTION sync_detected_campaign();
