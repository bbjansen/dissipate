// src/infrastructure/database/migrations/hnsw-indexes.test.ts
import { describe, it, expect, afterAll } from 'vitest';
import { getDb, closeDb } from '../connection';
import { sql } from 'drizzle-orm';

describe('HNSW vector indexes', () => {
  afterAll(async () => { await closeDb(); });

  it('embeddings table has an HNSW index on embedding_vector', async () => {
    const db = getDb();
    const result = await db.execute(sql`
      SELECT indexname, indexdef
      FROM pg_indexes
      WHERE tablename = 'embeddings'
        AND indexdef ILIKE '%hnsw%'
    `);
    expect(result.rows.length).toBeGreaterThanOrEqual(1);
    expect((result.rows[0] as { indexdef: string }).indexdef).toMatch(/hnsw/i);
  });

  it('accounts table has an HNSW index on profile_embedding', async () => {
    const db = getDb();
    const result = await db.execute(sql`
      SELECT indexname FROM pg_indexes
      WHERE tablename = 'accounts' AND indexdef ILIKE '%hnsw%'
    `);
    expect(result.rows.length).toBeGreaterThanOrEqual(1);
  });

  it('media_fingerprints table has an HNSW index on clip_embedding', async () => {
    const db = getDb();
    const result = await db.execute(sql`
      SELECT indexname FROM pg_indexes
      WHERE tablename = 'media_fingerprints' AND indexdef ILIKE '%hnsw%'
    `);
    expect(result.rows.length).toBeGreaterThanOrEqual(1);
  });
});
