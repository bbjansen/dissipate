-- src/infrastructure/database/migrations/0002_hnsw_indexes.sql
-- HNSW vector indexes for ANN (approximate nearest neighbor) search.
-- These are plain SQL: run via psql or drizzle-kit custom migration.
--
-- IMPORTANT: HNSW indexes are single-threaded to build. Run during low-traffic windows
-- for large datasets. At MVP scale (<1M vectors) build time is negligible.
--
-- These indexes are on NON-HYPERTABLE tables only. HNSW is incompatible with
-- TimescaleDB columnstore compression. The observations.embedding column is NOT
-- HNSW-indexed for this reason.

-- embeddings table: sentence embedding ANN index (384-dim all-MiniLM-L6-v2 / bge-small-en)
-- m=24: higher graph connectivity → better recall at query time.
-- ef_construction=200: more candidates during build → better index quality (slower build).
CREATE INDEX IF NOT EXISTS idx_embeddings_vector_hnsw ON embeddings
    USING hnsw (embedding_vector vector_cosine_ops)
    WITH (m = 24, ef_construction = 200);

-- accounts: profile embedding (128-dim behavioral feature vector)
-- Lower m/ef_construction — profile embeddings are smaller and less recall-sensitive.
CREATE INDEX IF NOT EXISTS idx_accounts_profile_emb ON accounts
    USING hnsw (profile_embedding vector_cosine_ops)
    WITH (m = 16, ef_construction = 128);

-- media_fingerprints: CLIP visual similarity (512-dim ViT-B/32)
CREATE INDEX IF NOT EXISTS idx_media_clip_emb ON media_fingerprints
    USING hnsw (clip_embedding vector_cosine_ops)
    WITH (m = 16, ef_construction = 200);
