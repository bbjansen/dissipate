/// <reference types="chrome"/>

import { LocalSQLiteStore } from '../workers/storage/local-sqlite.store';
import { LocalObservationRepo } from '../repositories/local-observation.repo';
import { LocalAccountRepo } from '../repositories/local-account.repo';

// Lazy-initialized SQLite repos -- opened on first use, not at SW startup.
// MV3 SWs lose all in-memory state on restart, so we check actual
// variable state, not just the promise, to detect stale initialization.
let sqliteStore: LocalSQLiteStore | null = null;
let obsRepo: LocalObservationRepo | null = null;
let accountRepo: LocalAccountRepo | null = null;
let storeInitPromise: Promise<void> | null = null;

export async function getRepos(): Promise<{ obsRepo: LocalObservationRepo; accountRepo: LocalAccountRepo }> {
  // Fast path: already initialized and still alive
  if (sqliteStore && obsRepo && accountRepo) {
    return { obsRepo, accountRepo };
  }

  // Reset promise if variables are null (SW restarted after previous init)
  if (storeInitPromise && (!sqliteStore || !obsRepo || !accountRepo)) {
    storeInitPromise = null;
  }

  if (!storeInitPromise) {
    storeInitPromise = (async () => {
      sqliteStore = await LocalSQLiteStore.open();
      obsRepo = new LocalObservationRepo(sqliteStore);
      accountRepo = new LocalAccountRepo(sqliteStore);
    })();
  }
  await storeInitPromise;
  return { obsRepo: obsRepo!, accountRepo: accountRepo! };
}

export async function getStore(): Promise<LocalSQLiteStore> {
  await getRepos(); // ensures initialization
  return sqliteStore!;
}
