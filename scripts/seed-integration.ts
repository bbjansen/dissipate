// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Seed script for integration test environment.
 * Populates the test database with known fixtures so integration tests
 * have a predictable starting state.
 *
 * Usage:
 *   DATABASE_URL=postgres://... pnpm tsx scripts/seed-integration.ts
 */
import { Pool } from 'pg';
import { createHash } from 'node:crypto';

async function seed(): Promise<void> {
  const pool = new Pool({ connectionString: process.env['DATABASE_URL'] });

  console.log('[seed] Inserting test collectors...');
  const collectorHash = createHash('sha256').update('test-api-key-tier2').digest('hex');
  await pool.query(
    `
    INSERT INTO collectors (collector_id, collector_hash, trust_tier, trust_score, active)
    VALUES
      ('00000000-0000-0000-0000-000000000001', $1, 'trusted', 1.0, true),
      ('00000000-0000-0000-0000-000000000002',
        encode(digest('test-api-key-tier3', 'sha256'), 'hex'),
        'verified', 0.8, true)
    ON CONFLICT (collector_hash) DO NOTHING
  `,
    [collectorHash]
  );

  console.log('[seed] Integration test data seeded successfully');
  await pool.end();
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
