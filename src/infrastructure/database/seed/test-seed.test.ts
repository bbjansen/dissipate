// src/infrastructure/database/seed/test-seed.test.ts
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getDb, closeDb } from '../connection';
import { sql } from 'drizzle-orm';
import { runTestSeed } from './test-seed';

describe('test seed data', () => {
  beforeAll(async () => {
    await runTestSeed();
  });

  afterAll(async () => {
    await closeDb();
  });

  it('seeds exactly 1 collector', async () => {
    const db = getDb();
    const result = await db.execute(sql`
      SELECT COUNT(*) AS cnt FROM collectors
      WHERE collector_hash = 'test-collector-hmac-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
    `);
    expect(Number((result.rows[0] as { cnt: string }).cnt)).toBe(1);
  });

  it('seeds exactly 5 observations, all with dp_epsilon NOT NULL', async () => {
    const db = getDb();
    const result = await db.execute(sql`
      SELECT COUNT(*) AS cnt FROM observations
      WHERE first_collector_id = (
        SELECT collector_id FROM collectors
        WHERE collector_hash = 'test-collector-hmac-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
      )
      AND dp_epsilon IS NOT NULL
    `);
    expect(Number((result.rows[0] as { cnt: string }).cnt)).toBe(5);
  });

  it('privacy invariant holds: zero observations with NULL dp_epsilon', async () => {
    const db = getDb();
    const result = await db.execute(sql`
      SELECT COUNT(*) AS cnt FROM observations WHERE dp_epsilon IS NULL
    `);
    expect(Number((result.rows[0] as { cnt: string }).cnt)).toBe(0);
  });

  it('privacy invariant holds: zero embeddings with NULL dp_epsilon', async () => {
    const db = getDb();
    const result = await db.execute(sql`
      SELECT COUNT(*) AS cnt FROM embeddings WHERE dp_epsilon IS NULL
    `);
    expect(Number((result.rows[0] as { cnt: string }).cnt)).toBe(0);
  });
});
