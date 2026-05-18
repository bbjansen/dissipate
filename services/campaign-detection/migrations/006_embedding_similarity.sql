-- Embedding-based similarity detection (replaces pg_trgm text similarity)
-- Uses pgvector cosine distance on 384-dim embeddings

-- Create HNSW index for fast approximate nearest neighbor search
-- Only index observations that have embeddings
CREATE INDEX IF NOT EXISTS idx_obs_embedding_hnsw
  ON observations USING hnsw (embedding vector_cosine_ops)
  WHERE embedding IS NOT NULL;

-- Function to find similar observations and create co_posts_text edges
CREATE OR REPLACE FUNCTION refresh_embedding_similarity_edges(
  similarity_threshold float DEFAULT 0.85,
  lookback_days int DEFAULT 7,
  max_edges int DEFAULT 5000
) RETURNS int AS $$
DECLARE
  new_edges int;
BEGIN
  INSERT INTO edges (
    source_platform_author_id, target_platform_author_id,
    platform, edge_type, weight,
    window_start, window_end
  )
  SELECT
    a.platform_author_id,
    b.platform_author_id,
    a.platform::text,
    'co_posts_text',
    (1.0 - (a.embedding <=> b.embedding))::real AS sim_score,
    LEAST(a.observed_at, b.observed_at),
    GREATEST(a.observed_at, b.observed_at)
  FROM observations a
  JOIN observations b
    ON a.observation_id < b.observation_id
    AND a.platform_author_id != b.platform_author_id
    AND a.embedding IS NOT NULL
    AND b.embedding IS NOT NULL
    AND (1.0 - (a.embedding <=> b.embedding)) >= similarity_threshold
  WHERE a.observed_at > NOW() - make_interval(days => lookback_days)
    AND b.observed_at > NOW() - make_interval(days => lookback_days)
    AND a.deleted_at IS NULL
    AND b.deleted_at IS NULL
  LIMIT max_edges
  ON CONFLICT DO NOTHING;

  GET DIAGNOSTICS new_edges = ROW_COUNT;
  RETURN new_edges;
END;
$$ LANGUAGE plpgsql;
