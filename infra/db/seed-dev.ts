// Dev seed. Idempotent. Runs after `migrate.ts` against the same DataSource,
// so every insert goes through the same entity metadata the app uses.
//
// Seeds:
//   - A dev collector whose raw key is `DEV_COLLECTOR_KEY`. The extension's
//     service worker hard-codes the same value and sends it as `X-API-Key`.
//
// The mapping between the raw key and the row is
// `api_key_lookup_hash = HMAC-SHA256(API_KEY_LOOKUP_PEPPER, raw_key)`. Both
// the seed and the API resolver compute it via `computeApiKeyLookupHash` so
// there is exactly one definition.

import 'reflect-metadata';
import dataSource from '../../libs/persistence/src/database/data-source';
import { Collector } from '../../libs/persistence/src/database/entities/collector.entity';
import { computeApiKeyLookupHash } from '../../libs/crypto/src/api-key-hash';

const DEV_COLLECTOR_KEY = 'test-collector-dev-key-hash-64chars-xxxxxxxxxxxxxxxxxxxxxxxxxx';

async function main(): Promise<void> {
  const pepper = process.env['API_KEY_LOOKUP_PEPPER'];
  if (!pepper) {
    throw new Error(
      'API_KEY_LOOKUP_PEPPER is required to seed the dev collector. ' +
        'Generate one with: openssl rand -hex 32'
    );
  }

  await dataSource.initialize();
  try {
    const lookupHash = computeApiKeyLookupHash(DEV_COLLECTOR_KEY, pepper);
    const repo = dataSource.getRepository(Collector);

    await repo.upsert(
      {
        api_key_lookup_hash: lookupHash,
        display_name: 'Dev Extension',
        trust_tier: 'unverified',
        trust_score: 0.5,
        active: true,
      },
      ['api_key_lookup_hash']
    );

    console.log('[seed] dev collector ready');
  } finally {
    await dataSource.destroy();
  }
}

main().catch((err: unknown) => {
  console.error('[seed] failed:', err);
  process.exit(1);
});
