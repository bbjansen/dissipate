// TypeORM migration runner. Idempotent — re-running is a no-op once every
// migration is recorded in `typeorm_migrations`.
//
//   node -r @swc-node/register -r reflect-metadata infra/db/migrate.ts

import 'reflect-metadata';
import dataSource from '../../libs/persistence/src/database/data-source';

async function main(): Promise<void> {
  console.log('[migrate] initializing data source');
  await dataSource.initialize();
  try {
    console.log('[migrate] running pending migrations');
    const applied = await dataSource.runMigrations({ transaction: 'each' });
    if (applied.length === 0) {
      console.log('[migrate] no pending migrations');
    } else {
      for (const m of applied) {
        console.log(`[migrate] applied: ${m.name}`);
      }
    }
  } finally {
    await dataSource.destroy();
  }
}

main().catch((err: unknown) => {
  console.error('[migrate] failed:', err);
  process.exit(1);
});
