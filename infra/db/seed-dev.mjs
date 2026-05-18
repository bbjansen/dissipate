/**
 * Dev seed: inserts the test collector so the extension can authenticate.
 * Run after drizzle-kit migrate completes.
 */
import postgres from 'postgres';

const sql = postgres(process.env.DATABASE_URL);

await sql`
  INSERT INTO collectors (
    collector_hash,
    display_name,
    trust_tier,
    trust_score,
    active
  ) VALUES (
    'test-collector-dev-key-hash-64chars-xxxxxxxxxxxxxxxxxxxxxxxxxx',
    'Dev Extension',
    'unverified',
    0.5,
    true
  )
  ON CONFLICT (collector_hash) DO NOTHING
`;

console.log('[seed] dev collector ready');
await sql.end();
