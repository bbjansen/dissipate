// src/infrastructure/database/migrations/retention-policies.test.ts
import { describe, it, expect, afterAll } from 'vitest';
import { getDb, closeDb } from '../connection';
import { sql } from 'drizzle-orm';

describe('TimescaleDB retention policies', () => {
  afterAll(async () => { await closeDb(); });

  it('observations hypertable has a retention policy configured', async () => {
    const db = getDb();
    // TimescaleDB stores hypertable_id in config; join with catalog to resolve table name.
    const result = await db.execute(sql`
      SELECT j.job_id, j.config
      FROM timescaledb_information.jobs j
      JOIN _timescaledb_catalog.hypertable h
        ON (j.config->>'hypertable_id')::int = h.id
      WHERE j.application_name LIKE 'Retention Policy%'
        AND h.table_name = 'observations'
    `);
    expect(result.rows.length).toBeGreaterThanOrEqual(1);
  });

  it('events_log hypertable has a retention policy configured', async () => {
    const db = getDb();
    const result = await db.execute(sql`
      SELECT j.job_id, j.config
      FROM timescaledb_information.jobs j
      JOIN _timescaledb_catalog.hypertable h
        ON (j.config->>'hypertable_id')::int = h.id
      WHERE j.application_name LIKE 'Retention Policy%'
        AND h.table_name = 'events_log'
    `);
    expect(result.rows.length).toBeGreaterThanOrEqual(1);
  });
});
