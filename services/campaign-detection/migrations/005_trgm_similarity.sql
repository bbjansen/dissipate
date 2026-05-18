-- pg_trgm similarity detection for co_posts_text edges
-- Finds paraphrased content across different authors

-- GIN index for fast similarity searches on text_excerpt
CREATE INDEX IF NOT EXISTS idx_obs_text_excerpt_trgm
  ON observations USING gin (text_excerpt gin_trgm_ops)
  WHERE text_excerpt IS NOT NULL AND length(text_excerpt) > 30;

-- Materialized view: similar text pairs across different authors
-- Refreshed periodically by the campaign-detection engine
CREATE MATERIALIZED VIEW IF NOT EXISTS mv_text_similarity AS
SELECT
  a.observation_id AS obs_a,
  b.observation_id AS obs_b,
  a.platform_author_id AS author_a,
  b.platform_author_id AS author_b,
  a.platform AS platform,
  similarity(a.text_excerpt, b.text_excerpt) AS sim_score,
  a.observed_at AS observed_a,
  b.observed_at AS observed_b
FROM observations a
JOIN observations b
  ON a.observation_id < b.observation_id
  AND a.platform_author_id != b.platform_author_id
  AND a.text_excerpt % b.text_excerpt  -- pg_trgm operator: similarity > current threshold
WHERE a.text_excerpt IS NOT NULL
  AND b.text_excerpt IS NOT NULL
  AND length(a.text_excerpt) > 30
  AND length(b.text_excerpt) > 30
  AND a.observed_at > NOW() - INTERVAL '7 days'
  AND b.observed_at > NOW() - INTERVAL '7 days'
WITH NO DATA;

CREATE UNIQUE INDEX IF NOT EXISTS idx_mv_text_sim_pair
  ON mv_text_similarity (obs_a, obs_b);
CREATE INDEX IF NOT EXISTS idx_mv_text_sim_score
  ON mv_text_similarity (sim_score DESC);
CREATE INDEX IF NOT EXISTS idx_mv_text_sim_author_a
  ON mv_text_similarity (author_a);
CREATE INDEX IF NOT EXISTS idx_mv_text_sim_author_b
  ON mv_text_similarity (author_b);

-- Set the similarity threshold (default 0.3 is too low for us)
SELECT set_limit(0.4);

-- Function to refresh and create co_posts_text edges from similar pairs
CREATE OR REPLACE FUNCTION refresh_text_similarity_edges() RETURNS void AS $$
BEGIN
  -- Refresh the materialized view
  REFRESH MATERIALIZED VIEW CONCURRENTLY mv_text_similarity;

  -- Upsert co_posts_text edges from similar text pairs
  INSERT INTO edges (
    source_platform_author_id, target_platform_author_id,
    platform, edge_type, weight,
    window_start, window_end
  )
  SELECT
    author_a, author_b,
    platform, 'co_posts_text',
    sim_score,
    LEAST(observed_a, observed_b),
    GREATEST(observed_a, observed_b)
  FROM mv_text_similarity
  WHERE sim_score >= 0.5
  ON CONFLICT DO NOTHING;
END;
$$ LANGUAGE plpgsql;
