// libs/persistence/src/database/privacy-invariant.spec.ts
//
// Authoritative privacy invariant verification (TypeORM port of the legacy
// Drizzle-based `src/infrastructure/database/privacy-invariant.test.ts`).
//
// This spec drives the standalone `dataSource` defined in `data-source.ts`,
// applies all pending TypeORM migrations against a real Postgres database,
// and asserts the three core invariants:
//   1. No persisted observation may have NULL dp_epsilon.
//   2. No persisted embedding may have NULL dp_epsilon.
//   3. The DB schema rejects direct INSERTs that try to bypass invariant (1).
//
// Runs in CI on every PR (Privacy Invariant workflow). Any non-zero result
// blocks the merge. Skipped at unit-test time when DATABASE_URL is not set so
// developers can run `pnpm -r test` without infra spun up.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import dataSource from './data-source';

const DATABASE_URL = process.env['DATABASE_URL'];

const describeIfDb = DATABASE_URL ? describe : describe.skip;

describeIfDb('Privacy Invariant: dp_epsilon NOT NULL', () => {
  beforeAll(async () => {
    if (!dataSource.isInitialized) {
      await dataSource.initialize();
    }
    await dataSource.runMigrations({ transaction: 'all' });
  });

  afterAll(async () => {
    if (dataSource.isInitialized) {
      await dataSource.destroy();
    }
  });

  it('no observations are stored without a documented privacy budget (dp_epsilon)', async () => {
    const result = await dataSource.query<Array<{ invariant_violations: string }>>(`
      SELECT COUNT(*)::text AS invariant_violations
      FROM observations
      WHERE dp_epsilon IS NULL
    `);
    const row = result[0];
    if (!row) throw new Error('Unexpected empty count() result');
    const violations = Number(row.invariant_violations);
    expect(violations).toBe(0);
  });

  it('no embeddings are stored without a documented privacy budget (dp_epsilon)', async () => {
    const result = await dataSource.query<Array<{ invariant_violations: string }>>(`
      SELECT COUNT(*)::text AS invariant_violations
      FROM embeddings
      WHERE dp_epsilon IS NULL
    `);
    const row = result[0];
    if (!row) throw new Error('Unexpected empty count() result');
    const violations = Number(row.invariant_violations);
    expect(violations).toBe(0);
  });

  it('DB schema enforces dp_epsilon NOT NULL — insert attempt fails at constraint', async () => {
    await expect(
      dataSource.query(`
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
          NULL
        )
      `)
    ).rejects.toThrow();
  });
});
