import { describe, it, expect, beforeAll } from 'vitest';
import { LocalSQLiteStore } from '../src/workers/storage/local-sqlite.store';

describe('LocalSQLiteStore', () => {
  let store: LocalSQLiteStore;

  beforeAll(async () => {
    store = new LocalSQLiteStore();
    await store.initialize();
  });

  it('initializes without throwing', () => {
    expect(store.isReady()).toBe(true);
  });

  it('applies schema: observations table exists', async () => {
    const rows = await store.query<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type='table' AND name='observations'"
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.name).toBe('observations');
  });

  it('applies schema: accounts table exists', async () => {
    const rows = await store.query<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type='table' AND name='accounts'"
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.name).toBe('accounts');
  });
});
