import { describe, it, expect } from 'vitest';

import { openInMemorySqlite } from '../../src/storage/sqlite/driver';
import { runMigrations, listAppliedMigrations } from '../../src/storage/sqlite/migration-runner';

describe('migration-runner', () => {
  it('applies 0001_baseline on a fresh db and records it', async () => {
    const db = await openInMemorySqlite();
    await runMigrations(db);
    const applied = await listAppliedMigrations(db);
    expect(applied).toEqual(['0001_baseline.sql']);
    const tables = await db.query<{ name: string }>(
      "SELECT name FROM sqlite_schema WHERE type='table' ORDER BY name"
    );
    expect(tables.map((t) => t.name)).toEqual(
      expect.arrayContaining([
        '_schema_migrations',
        'accounts',
        'observations',
        'debug_identity_map',
      ])
    );
  });

  it('is idempotent — running twice applies each migration once', async () => {
    const db = await openInMemorySqlite();
    await runMigrations(db);
    await runMigrations(db); // must not throw
    const applied = await listAppliedMigrations(db);
    expect(applied).toEqual(['0001_baseline.sql']);
  });
});
