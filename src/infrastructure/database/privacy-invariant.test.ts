// src/infrastructure/database/privacy-invariant.test.ts
// This test is the authoritative privacy invariant check.
// It runs in CI on every PR. Any non-zero result blocks the merge.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getDb, closeDb } from './connection';
import { sql } from 'drizzle-orm';
import { runTestSeed } from './seed/test-seed';

describe('Privacy Invariant: dp_epsilon NOT NULL', () => {
  beforeAll(async () => { await runTestSeed(); });
  afterAll(async () => { await closeDb(); });

  it('no observations are stored without a documented privacy budget (dp_epsilon)', async () => {
    const db = getDb();
    const result = await db.execute(sql`
      SELECT COUNT(*) AS invariant_violations
      FROM observations
      WHERE dp_epsilon IS NULL
    `);
    const violations = Number(
      (result.rows[0] as { invariant_violations: string }).invariant_violations,
    );
    expect(violations).toBe(0);
  });

  it('no embeddings are stored without a documented privacy budget (dp_epsilon)', async () => {
    const db = getDb();
    const result = await db.execute(sql`
      SELECT COUNT(*) AS invariant_violations
      FROM embeddings
      WHERE dp_epsilon IS NULL
    `);
    const violations = Number(
      (result.rows[0] as { invariant_violations: string }).invariant_violations,
    );
    expect(violations).toBe(0);
  });

  it('DB schema enforces dp_epsilon NOT NULL — insert attempt fails at constraint', async () => {
    const db = getDb();
    // Attempt to bypass application validation and insert directly.
    await expect(
      db.execute(sql`
        INSERT INTO observations (
          observation_id, observed_at, platform, platform_post_id, platform_author_id,
          first_seen_at, last_seen_at, obs_type, first_collector_id, dp_epsilon
        ) VALUES (
          gen_random_uuid(),
          now(),
          'reddit',
          'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff',
          'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff',
          now(), now(), 'post',
          gen_random_uuid(),
          NULL  -- intentional invariant violation
        )
      `),
    ).rejects.toThrow();
  });
});
