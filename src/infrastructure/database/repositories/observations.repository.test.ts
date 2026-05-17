// src/infrastructure/database/repositories/observations.repository.test.ts
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { closeDb, getDb } from '../connection';
import { ObservationsRepository } from './observations.repository';
import { runTestSeed } from '../seed/test-seed';
import { sql } from 'drizzle-orm';

const repo = new ObservationsRepository();
const TEST_AUTHOR_ID = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
const TEST_PLATFORM = 'x_twitter' as const;

describe('ObservationsRepository', () => {
  beforeAll(async () => {
    await runTestSeed();
    // Clean up any prior findByTextHash test data to ensure idempotency
    const db = getDb();
    await db.execute(sql`DELETE FROM observations WHERE platform_post_id = 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee'`);
  });
  afterAll(async () => { await closeDb(); });

  it('findByAuthor returns observations for a given author + platform', async () => {
    const results = await repo.findByAuthor({
      platformAuthorId: TEST_AUTHOR_ID,
      platform: TEST_PLATFORM,
      from: new Date('2026-05-01T00:00:00Z'),
      to: new Date('2026-05-02T00:00:00Z'),
    });
    expect(results.length).toBeGreaterThanOrEqual(5);
    results.forEach((obs) => {
      expect(obs.platformAuthorId).toBe(TEST_AUTHOR_ID);
      expect(obs.dpEpsilon).not.toBeNull();
    });
  });

  it('insert rejects an observation with null dp_epsilon at DB constraint level', async () => {
    await expect(
      repo.insert({
        observedAt: new Date(),
        platform: 'reddit',
        platformPostId: 'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc',
        platformAuthorId: 'dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd',
        firstSeenAt: new Date(),
        lastSeenAt: new Date(),
        obsType: 'post',
        dpEpsilon: null as unknown as number,  // intentionally violating invariant
        firstCollectorId: '00000000-0000-0000-0000-000000000000',
        collectorCount: 1,
      }),
    ).rejects.toThrow();
  });

  it('findByTextHash returns observations with a matching text hash', async () => {
    // Insert an observation with a known text hash
    const knownHash = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
    await repo.insert({
      observedAt: new Date('2026-05-01T13:00:00Z'),
      platform: 'x_twitter',
      platformPostId: 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee',
      platformAuthorId: TEST_AUTHOR_ID,
      firstSeenAt: new Date('2026-05-01T13:00:00Z'),
      lastSeenAt: new Date('2026-05-01T13:00:00Z'),
      obsType: 'post',
      textHash: knownHash,
      dpEpsilon: 1.0,
      firstCollectorId: '00000000-0000-0000-0000-000000000001',
      collectorCount: 1,
    });

    const matches = await repo.findByTextHash(knownHash);
    expect(matches.length).toBeGreaterThanOrEqual(1);
    expect(matches[0]!.textHash).toBe(knownHash);
  });
});
