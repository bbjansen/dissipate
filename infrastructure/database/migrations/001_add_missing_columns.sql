-- Migration: add missing columns referenced by trust-scoring and CCM agents
-- Date: 2026-05-21

-- accounts: trust freshness & cross-validation columns
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS freshness_score  real;
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS overlap_score    real;
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS last_active_at   timestamptz;

-- edges: CCM batch score
ALTER TABLE edges ADD COLUMN IF NOT EXISTS ccm_score real;
