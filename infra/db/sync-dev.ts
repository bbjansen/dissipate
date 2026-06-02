// Dev-only schema sync via TypeORM dataSource.synchronize(). Run as:
//   node -r @swc-node/register -r reflect-metadata infra/db/sync-dev.ts
import 'reflect-metadata';
import dataSource from '../../infrastructure/src/database/data-source';

async function main(): Promise<void> {
  console.log('[sync-dev] initializing data source');
  await dataSource.initialize();
  console.log('[sync-dev] synchronizing schema (dev-only)');
  await dataSource.synchronize();
  console.log('[sync-dev] schema synced');
  await dataSource.destroy();
}

main().catch((err: unknown) => {
  console.error('[sync-dev] failed:', err);
  process.exit(1);
});
