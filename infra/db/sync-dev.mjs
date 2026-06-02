// Dev-only schema sync. Reads the TypeORM DataSource at
// infrastructure/src/database/data-source.ts, calls `.synchronize()` so all
// @Entity classes become tables, then runs the seed. For prod, generate proper
// migration files via `typeorm migration:generate` and use migration:run instead.
import 'reflect-metadata';
import { register } from 'node:module';

// Allow .ts entity imports under Node by routing through a loader.
// swc-node is already a workspace dep used by apps/api.
register('@swc-node/register/esm', import.meta.url);

const { default: dataSource } = await import('../../infrastructure/src/database/data-source.ts');

console.log('[sync-dev] initializing data source');
await dataSource.initialize();

console.log('[sync-dev] synchronizing schema (dev-only — replaces typeorm migration:run)');
await dataSource.synchronize();

console.log('[sync-dev] schema synced');
await dataSource.destroy();
