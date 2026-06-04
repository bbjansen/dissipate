// SPDX-License-Identifier: AGPL-3.0-only
import { createHash } from 'crypto';
import { Pool } from 'pg';

export async function waitForApi(url: string, maxWaitMs = 30_000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < maxWaitMs) {
    try {
      const res = await fetch(`${url}/health`);
      if (res.ok) return;
    } catch {
      /* not ready yet */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`API at ${url} did not become healthy within ${maxWaitMs}ms`);
}

/** Ensures required PostgreSQL extensions are installed. */
export async function ensureExtensions(databaseUrl: string): Promise<void> {
  const pool = new Pool({ connectionString: databaseUrl });
  await pool.query(`
    CREATE EXTENSION IF NOT EXISTS timescaledb;
    CREATE EXTENSION IF NOT EXISTS vector;
  `);
  await pool.end();
}

/**
 * Seeds the test database with a known collector so ingestion tests have a
 * valid API key to authenticate against.
 */
export async function seedTestData(pool: Pool): Promise<void> {
  const collectorHash = createHash('sha256').update('test-api-key-tier2').digest('hex');
  await pool.query(
    `
    INSERT INTO collectors (collector_id, collector_hash, trust_tier, trust_score, active)
    VALUES ('00000000-0000-0000-0000-000000000001', $1, 'trusted', 1.0, true)
    ON CONFLICT (collector_hash) DO NOTHING
  `,
    [collectorHash]
  );
}

export async function assertObservationStored(
  databaseUrl: string,
  platformPostId: string
): Promise<boolean> {
  const pool = new Pool({ connectionString: databaseUrl });
  const res = await pool.query(`SELECT 1 FROM observations WHERE platform_post_id = $1 LIMIT 1`, [
    platformPostId,
  ]);
  await pool.end();
  return res.rowCount !== null && res.rowCount > 0;
}
