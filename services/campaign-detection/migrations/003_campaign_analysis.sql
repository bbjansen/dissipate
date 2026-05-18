-- Tier 2 deep analysis results table
CREATE TABLE IF NOT EXISTS campaign_analysis (
    analysis_id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_id           UUID REFERENCES campaigns(campaign_id),
    account_id            TEXT,
    trigger_type          TEXT NOT NULL,
    model_used            TEXT NOT NULL,
    narrative_summary     TEXT,
    threat_actor_profile  JSONB DEFAULT '{}',
    tactics_techniques    TEXT[] DEFAULT '{}',
    target_analysis       JSONB DEFAULT '{}',
    recommended_actions   TEXT[] DEFAULT '{}',
    confidence_level      TEXT DEFAULT 'low',
    raw_llm_response      JSONB DEFAULT '{}',
    created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_campaign_analysis_campaign ON campaign_analysis(campaign_id);
CREATE INDEX IF NOT EXISTS idx_campaign_analysis_account ON campaign_analysis(account_id) WHERE account_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_campaign_analysis_created ON campaign_analysis(created_at);
