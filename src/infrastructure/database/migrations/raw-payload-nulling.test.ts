// src/infrastructure/database/migrations/raw-payload-nulling.test.ts
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getDb, closeDb } from '../connection';
import { sql } from 'drizzle-orm';

describe('raw_payload nulling job', () => {
  beforeAll(async () => {
    const db = getDb();
    // Insert an event with received_at 73 hours ago so the procedure should NULL it
    await db.execute(sql`
      INSERT INTO events_log (
        event_id, event_type, collector_id, received_at, raw_payload,
        platform, platform_post_id, payload_hash, payload_size
      ) VALUES (
        gen_random_uuid(),
        'test_event',
        gen_random_uuid(),
        now() - INTERVAL '73 hours',
        '{"test": true}'::text,
        'x_twitter',
        'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
        'abc123',
        14
      )
    `);
    // Insert a recent event (1 hour ago) that must NOT be NULLed
    await db.execute(sql`
      INSERT INTO events_log (
        event_id, event_type, collector_id, received_at, raw_payload,
        platform, platform_post_id, payload_hash, payload_size
      ) VALUES (
        gen_random_uuid(),
        'test_event_recent',
        gen_random_uuid(),
        now() - INTERVAL '1 hour',
        '{"recent": true}'::text,
        'x_twitter',
        'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
        'def456',
        15
      )
    `);
  });

  afterAll(async () => {
    const db = getDb();
    await db.execute(sql`
      DELETE FROM events_log WHERE event_type IN ('test_event', 'test_event_recent')
    `);
    await closeDb();
  });

  it('NULLs raw_payload for events older than 72 hours after running the procedure', async () => {
    const db = getDb();
    // Call the procedure directly — simulates the scheduled job firing
    await db.execute(sql`CALL null_raw_payloads('{}'::jsonb)`);

    const stale = await db.execute(sql`
      SELECT raw_payload FROM events_log
      WHERE event_type = 'test_event'
    `);
    expect((stale.rows[0] as { raw_payload: unknown }).raw_payload).toBeNull();
  });

  it('does not NULL raw_payload for events within the 72-hour retention window', async () => {
    const db = getDb();
    const recent = await db.execute(sql`
      SELECT raw_payload FROM events_log
      WHERE event_type = 'test_event_recent'
    `);
    expect((recent.rows[0] as { raw_payload: unknown }).raw_payload).not.toBeNull();
  });
});
