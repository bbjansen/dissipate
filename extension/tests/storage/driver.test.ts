import { describe, it, expect, beforeAll } from 'vitest';

import { openInMemorySqlite } from '../../src/storage/sqlite/driver';
import { runMigrations } from '../../src/storage/sqlite/migration-runner';

describe('SqliteDriver (in-memory)', () => {
  let db: Awaited<ReturnType<typeof openInMemorySqlite>>;

  beforeAll(async () => {
    db = await openInMemorySqlite();
    await runMigrations(db);
  });

  it('initializes without throwing', () => {
    expect(db).toBeDefined();
  });

  it('applies migrations: observations table exists', async () => {
    const rows = await db.query<{ name: string }>(
      "SELECT name FROM sqlite_schema WHERE type='table' AND name='observations'"
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.name).toBe('observations');
  });

  it('applies migrations: accounts table exists', async () => {
    const rows = await db.query<{ name: string }>(
      "SELECT name FROM sqlite_schema WHERE type='table' AND name='accounts'"
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.name).toBe('accounts');
  });
});
