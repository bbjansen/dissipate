// src/infrastructure/database/seed/test-seed.ts
// Deterministic seed for integration tests. Idempotent: safe to run multiple times.
// All identifiers are HMAC pseudonyms (64-char hex). Never stores real identities.
import { getDb } from '../connection';
import { collectors } from '../schema/collectors.schema';
import { observations } from '../schema/observations.schema';
import { embeddings } from '../schema/embeddings.schema';
import { sql } from 'drizzle-orm';
import { eq } from 'drizzle-orm';

// Fixed pseudonym for test collector (64-char hex, simulating HMAC output)
const TEST_COLLECTOR_HASH =
  'test-collector-hmac-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';

export async function runTestSeed(): Promise<void> {
  const db = getDb();

  // --- Clean slate (idempotent) ---
  // Delete in dependency order to avoid FK violations.
  await db.execute(sql`DELETE FROM embeddings WHERE observation_id IN (
    SELECT observation_id FROM observations WHERE first_collector_id = (
      SELECT collector_id FROM collectors WHERE collector_hash = ${TEST_COLLECTOR_HASH}
    )
  )`);
  await db.execute(sql`DELETE FROM observations WHERE first_collector_id = (
    SELECT collector_id FROM collectors WHERE collector_hash = ${TEST_COLLECTOR_HASH}
  )`);
  await db.execute(sql`DELETE FROM collectors WHERE collector_hash = ${TEST_COLLECTOR_HASH}`);

  // --- Insert test collector ---
  const [collector] = await db
    .insert(collectors)
    .values({
      collectorHash: TEST_COLLECTOR_HASH,
      trustTier: 'provisional',
      trustScore: 0.75,
      totalSubmissions: 5,
      acceptedSubmissions: 5,
      hmacKeyVersion: '2026-Q1',
      consentVersion: '1.0',
      consentGivenAt: new Date('2026-01-01T00:00:00Z'),
    })
    .returning({ collectorId: collectors.collectorId });

  const collectorId = collector!.collectorId;

  // --- Insert 5 test observations ---
  // All have dp_epsilon set (privacy invariant).
  // platformAuthorId and platformPostId are 64-char hex HMAC pseudonyms.
  const now = new Date('2026-05-01T12:00:00Z');
  const testObservations = Array.from({ length: 5 }, (_, i) => ({
    observedAt: new Date(now.getTime() + i * 3600_000),
    platform: 'x_twitter' as const,
    platformPostId: `aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa000${i}`,
    platformAuthorId: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
    firstSeenAt: new Date(now.getTime() + i * 3600_000),
    lastSeenAt: new Date(now.getTime() + i * 3600_000),
    obsType: 'post' as const,
    dpEpsilon: 1.0,  // PRIVACY INVARIANT: always set, never null
    firstCollectorId: collectorId,
    collectorCount: 1,
  }));

  const insertedObs = await db
    .insert(observations)
    .values(testObservations)
    .returning({ observationId: observations.observationId });

  // --- Insert one embedding per observation ---
  // dp_epsilon is also NOT NULL on embeddings (same privacy invariant).
  await db.insert(embeddings).values(
    insertedObs.map(({ observationId }) => ({
      observationId,
      // 384-dim zero vector (DP-noised representation for test purposes)
      embeddingVector: Array(384).fill(0.0),
      dpEpsilon: '1.0000',  // decimal precision 10,4
      modelVersion: 'all-MiniLM-L6-v2-test',
    })),
  );
}

// Allow running directly: tsx src/infrastructure/database/seed/test-seed.ts
if (process.argv[1] === new URL(import.meta.url).pathname) {
  runTestSeed()
    .then(() => { console.log('Test seed complete'); process.exit(0); })
    .catch((err) => { console.error('Seed failed:', err); process.exit(1); });
}
