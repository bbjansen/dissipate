// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Full pipeline integration test:
 *   Extension-format payload
 *     -> POST /v1/ingest/observations (ingestion API)
 *     -> RabbitMQ ingest.raw
 *     -> Validation worker
 *     -> observations table (PostgreSQL)
 *
 * Runs in CI via: pnpm test:int
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { Pool } from 'pg';
import { pseudonymize } from '@dissipate/crypto';
import type { ObservationSyncItem } from '@dissipate/domain';
import { waitForApi, ensureExtensions, seedTestData, assertObservationStored } from './setup.js';

const API_URL      = process.env['API_URL']      ?? 'http://localhost:3000';
const DATABASE_URL = process.env['DATABASE_URL'] ?? '';
const TEST_API_KEY = 'test-api-key-tier2';
const TEST_HMAC_KEY = '0'.repeat(64);

const PLATFORM_POST_ID   = `test-post-${Date.now()}`;
const PLATFORM_AUTHOR_ID = `test-author-${Date.now()}`;

let pseudoPostId: string;
let pseudoAuthorId: string;
let pool: Pool;

beforeAll(async () => {
  pool = new Pool({ connectionString: DATABASE_URL });
  await ensureExtensions(DATABASE_URL);
  await seedTestData(pool);
  await waitForApi(API_URL);
  pseudoPostId   = await pseudonymize(PLATFORM_POST_ID,   TEST_HMAC_KEY);
  pseudoAuthorId = await pseudonymize(PLATFORM_AUTHOR_ID, TEST_HMAC_KEY);
});

describe('test harness', () => {
  it('seeded collector exists in the database', async () => {
    const res = await pool.query(
      `SELECT collector_id FROM collectors WHERE collector_id = '00000000-0000-0000-0000-000000000001' LIMIT 1`,
    );
    expect(res.rowCount).toBe(1);
  });
});

describe('full ingestion pipeline', () => {
  it('accepts a valid observation and stores it', async () => {
    const obs: ObservationSyncItem = {
      platform:           'x_twitter',
      platform_post_id:   pseudoPostId,
      platform_author_id: pseudoAuthorId,
      observed_at:        new Date().toISOString(),
      obs_type:           'post',
      text_hash:          'a'.repeat(64),
      text_length:        140,
      text_excerpt:       null,
      language:           'en',
      cc_who:             null,
      cc_what:            null,
      cc_whom:            null,
      cc_citing:          null,
      cc_sentiment:       null,
      hashtags:           ['#test'],
      urls:               [],
      phash:              null,
      dhash:              null,
      stego_flag:         false,
      stego_score:        null,
      automation_score:   null,
      coordination_score: null,
      collector_tier:     'tier2',
      dp_epsilon:         1.0,
    };

    const res = await fetch(`${API_URL}/v1/ingest/observations`, {
      method:  'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key':    TEST_API_KEY,
      },
      body: JSON.stringify({ observations: [obs] }),
    });

    expect(res.status).toBe(202);

    // Wait up to 5s for the observation to propagate through RabbitMQ workers
    let stored = false;
    for (let i = 0; i < 10; i++) {
      stored = await assertObservationStored(DATABASE_URL, pseudoPostId);
      if (stored) break;
      await new Promise(r => setTimeout(r, 500));
    }

    expect(stored).toBe(true);
  });

  it('rejects observations without API key', async () => {
    const res = await fetch(`${API_URL}/v1/ingest/observations`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ observations: [] }),
    });
    expect(res.status).toBe(401);
  });
});
