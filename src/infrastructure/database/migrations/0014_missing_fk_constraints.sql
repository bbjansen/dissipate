-- FK on observations.first_collector_id (orphan prevention)
-- Note: observations is a hypertable, so we use a trigger-based approach
-- since hypertables don't support traditional FKs well.
-- Instead, add a partial index for fast lookups:
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_obs_collector_id
  ON observations (first_collector_id)
  WHERE first_collector_id IS NOT NULL;

-- Fix edges.campaign_id cascade behavior
-- Change from SET NULL to CASCADE so edges are removed with their campaign
ALTER TABLE edges DROP CONSTRAINT IF EXISTS edges_campaign_id_campaigns_campaign_id_fk;
ALTER TABLE edges ADD CONSTRAINT edges_campaign_id_campaigns_campaign_id_fk
  FOREIGN KEY (campaign_id) REFERENCES campaigns(campaign_id) ON DELETE CASCADE;
