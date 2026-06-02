/// <reference types="chrome"/>

import { openSqlite } from '../storage/sqlite/driver';
import type { SqliteDriver } from '../storage/sqlite/driver';
import { runMigrations } from '../storage/sqlite/migration-runner';
import { LocalObservationRepo } from '../repositories/local-observation.repo';
import { LocalAccountRepo } from '../repositories/local-account.repo';

// Lazy-initialized SQLite repos -- opened on first use, not at SW startup.
// MV3 SWs lose all in-memory state on restart, so we check actual
// variable state, not just the promise, to detect stale initialization.
let sqliteDriver: SqliteDriver | null = null;
let obsRepo: LocalObservationRepo | null = null;
let accountRepo: LocalAccountRepo | null = null;
let storeInitPromise: Promise<void> | null = null;

export async function getRepos(): Promise<{ obsRepo: LocalObservationRepo; accountRepo: LocalAccountRepo }> {
  // Fast path: already initialized and still alive
  if (sqliteDriver && obsRepo && accountRepo) {
    return { obsRepo, accountRepo };
  }

  // Reset promise if variables are null (SW restarted after previous init)
  if (storeInitPromise && (!sqliteDriver || !obsRepo || !accountRepo)) {
    storeInitPromise = null;
  }

  if (!storeInitPromise) {
    storeInitPromise = (async () => {
      sqliteDriver = await openSqlite();
      await runMigrations(sqliteDriver);
      obsRepo = new LocalObservationRepo(sqliteDriver);
      accountRepo = new LocalAccountRepo(sqliteDriver);
    })();
  }
  await storeInitPromise;
  return { obsRepo: obsRepo!, accountRepo: accountRepo! };
}

export async function getStore(): Promise<SqliteDriver> {
  await getRepos(); // ensures initialization
  return sqliteDriver!;
}
