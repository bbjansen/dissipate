// src/infrastructure/database/gdpr/cascade-delete.test.ts
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getDb, closeDb } from '../connection';
import { gdprCascadeDelete } from './cascade-delete';
import { runTestSeed } from '../seed/test-seed';
import { sql } from 'drizzle-orm';

describe('gdprCascadeDelete', () => {
  let collectorId: string;

  beforeAll(async () => {
    await runTestSeed();
    const db = getDb();
    // Clean up any prior test deletion_log entries for idempotency
    await db.execute(sql`DELETE FROM deletion_log WHERE request_reference IN ('DSAR-2026-001', 'HOLD-TEST-001')`);
    await db.execute(sql`DELETE FROM collectors WHERE collector_hash = 'held-collector-hmac-bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'`);
    const result = await db.execute(sql`
      SELECT collector_id FROM collectors
      WHERE collector_hash = 'test-collector-hmac-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
    `);
    collectorId = (result.rows[0] as { collector_id: string }).collector_id;
  });

  afterAll(async () => { await closeDb(); });

  it('deletes all observations for the collector', async () => {
    const result = await gdprCascadeDelete({
      collectorId,
      deletionType: 'gdpr_art17',
      triggeredBy: 'dsar_request',
      requestReference: 'DSAR-2026-001',
    });

    expect(result.observationsDeleted).toBe(5);
    expect(result.embeddingsDeleted).toBe(5);

    const db = getDb();
    const obsCount = await db.execute(sql`
      SELECT COUNT(*) AS cnt FROM observations
      WHERE first_collector_id = ${collectorId}::uuid
    `);
    expect(Number((obsCount.rows[0] as { cnt: string }).cnt)).toBe(0);
  });

  it('writes an immutable audit record to deletion_log', async () => {
    const db = getDb();
    const logEntry = await db.execute(sql`
      SELECT * FROM deletion_log
      WHERE triggered_by = 'dsar_request'
        AND request_reference = 'DSAR-2026-001'
    `);
    expect(logEntry.rows.length).toBe(1);
    const entry = logEntry.rows[0] as {
      deletion_type: string;
      observations_deleted: number;
      embeddings_deleted: number;
      completed_at: string;
    };
    expect(entry.deletion_type).toBe('gdpr_art17');
    expect(Number(entry.observations_deleted)).toBe(5);
    expect(entry.completed_at).not.toBeNull();
  });

  it('soft-deletes the collector row itself', async () => {
    const db = getDb();
    const result = await db.execute(sql`
      SELECT deleted_at FROM collectors WHERE collector_id = ${collectorId}::uuid
    `);
    // Collector row deleted in hard-delete step — row may not exist anymore
    // If hard-deleted: row count = 0. If soft-deleted only: deleted_at IS NOT NULL.
    const rows = result.rows as Array<{ deleted_at: string | null }>;
    if (rows.length > 0) {
      expect(rows[0]!.deleted_at).not.toBeNull();
    } else {
      expect(rows.length).toBe(0);
    }
  });

  it('privacy invariant still holds after deletion', async () => {
    const db = getDb();
    const result = await db.execute(sql`
      SELECT COUNT(*) AS cnt FROM observations WHERE dp_epsilon IS NULL
    `);
    expect(Number((result.rows[0] as { cnt: string }).cnt)).toBe(0);
  });

  it('writes regulatory_hold_applied: true to deletion_log when regulatoryHold option is true', async () => {
    // Seed a second collector with regulatory_hold = true so we can exercise the flag
    const db = getDb();
    await db.execute(sql`
      INSERT INTO collectors (collector_id, collector_hash, regulatory_hold)
      VALUES (
        'aaaaaaaa-0000-0000-0000-000000000002',
        'held-collector-hmac-bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
        true
      )
      ON CONFLICT (collector_hash) DO NOTHING
    `);

    await gdprCascadeDelete({
      collectorId: 'aaaaaaaa-0000-0000-0000-000000000002',
      deletionType: 'gdpr_art17',
      triggeredBy: 'admin',
      requestReference: 'HOLD-TEST-001',
      regulatoryHold: true,
    });

    const logEntry = await db.execute(sql`
      SELECT regulatory_hold_applied FROM deletion_log
      WHERE request_reference = 'HOLD-TEST-001'
    `);
    expect(logEntry.rows.length).toBe(1);
    expect(
      (logEntry.rows[0] as { regulatory_hold_applied: boolean }).regulatory_hold_applied,
    ).toBe(true);
  });
});
