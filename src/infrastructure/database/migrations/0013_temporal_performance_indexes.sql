CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_obs_author_platform_time
  ON observations (platform_author_id, platform, observed_at DESC)
  WHERE deleted_at IS NULL;
