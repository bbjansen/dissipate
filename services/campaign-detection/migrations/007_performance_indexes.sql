-- Composite index for time-proximity self-joins in edge export
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_cd_obs_author_time
  ON cd_observations (platform_author_id, observed_at);

-- Index for text similarity lookups
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_cd_obs_text_hash_time
  ON cd_observations (text_hash, observed_at)
  WHERE text_hash IS NOT NULL;

-- Index for hashtag unnest operations
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_cd_obs_hashtags
  ON cd_observations USING GIN (hashtags)
  WHERE hashtags IS NOT NULL AND array_length(hashtags, 1) > 0;
