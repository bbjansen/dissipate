// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Migration runner. Order matters:
 *   1. drizzle         — standard relational schema
 *   2. timescaledb-ddl — hypertables, compression, continuous aggregates
 *   3. pgvector-indexes — HNSW indexes (expensive; run last)
 *
 * Usage:
 *   pnpm tsx scripts/migrate.ts [--dry-run]
 */
import { drizzle }   from 'drizzle-orm/node-postgres';
import { migrate }   from 'drizzle-orm/node-postgres/migrator';
import { Pool }      from 'pg';

export type MigrationStage = 'drizzle' | 'timescaledb-ddl' | 'pgvector-indexes';

export function getMigrationOrder(): MigrationStage[] {
  return ['drizzle', 'timescaledb-ddl', 'pgvector-indexes'];
}

const TIMESCALEDB_DDL = `
-- Extensions MUST be created before any TimescaleDB function calls (CRITICAL-2).
-- Order: timescaledb first (provides create_hypertable), then supporting extensions.
CREATE EXTENSION IF NOT EXISTS timescaledb CASCADE;
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS btree_gin;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Idempotent: CREATE IF NOT EXISTS hypertables
SELECT create_hypertable('events',       'received_at', chunk_time_interval => INTERVAL '1 day',  if_not_exists => true);
SELECT create_hypertable('observations', 'observed_at', chunk_time_interval => INTERVAL '7 days', if_not_exists => true);

-- NOTE: Compression policies are a Stage 2 concern per ADR-002 (§"Stage 1: No compression yet").
-- Compression adds operational complexity not warranted at MVP scale.
-- Uncomment the block below only when graduating to Stage 2:
--
-- ALTER TABLE events       SET (timescaledb.compress, timescaledb.compress_orderby = 'received_at DESC');
-- ALTER TABLE observations SET (timescaledb.compress, timescaledb.compress_orderby = 'observed_at DESC');
-- -- Minimum safe intervals: 2× the chunk interval (events: 2 days, observations: 14 days)
-- SELECT add_compression_policy('events',       INTERVAL '2 days',  if_not_exists => true);
-- SELECT add_compression_policy('observations', INTERVAL '14 days', if_not_exists => true);
`;

const PGVECTOR_INDEXES = `
-- HNSW index for text embeddings (m=16, ef_construction=64 — starting defaults)
CREATE INDEX IF NOT EXISTS idx_embeddings_hnsw
  ON embeddings USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

-- HNSW index for CLIP embeddings
CREATE INDEX IF NOT EXISTS idx_media_fingerprints_clip_hnsw
  ON media_fingerprints USING hnsw (clip_embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

-- GIN indexes for array columns
CREATE INDEX IF NOT EXISTS idx_observations_hashtags ON observations USING gin (hashtags);
CREATE INDEX IF NOT EXISTS idx_observations_urls     ON observations USING gin (urls);
`;

async function run(dryRun = false): Promise<void> {
  const pool = new Pool({ connectionString: process.env['DATABASE_URL'] });
  const db   = drizzle(pool);

  console.log('[migrate] Stage 1: Drizzle ORM migrations');
  if (!dryRun) {
    await migrate(db, { migrationsFolder: './drizzle/migrations' });
  }

  console.log('[migrate] Stage 2: TimescaleDB DDL');
  if (!dryRun) await pool.query(TIMESCALEDB_DDL);

  console.log('[migrate] Stage 3: pgvector HNSW indexes');
  if (!dryRun) await pool.query(PGVECTOR_INDEXES);

  console.log('[migrate] All stages complete');
  await pool.end();
}

// Only run when executed directly (not when imported by tests)
const isMain = process.argv[1] != null && process.argv[1].endsWith('migrate.ts') ||
               (process.argv[1] != null && process.argv[1].endsWith('migrate.js'));

if (isMain) {
  const dryRun = process.argv.includes('--dry-run');
  run(dryRun).catch(err => { console.error(err); process.exit(1); });
}
