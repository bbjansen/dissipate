/**
 * Account repository — persists and retrieves `StoredAccount` rows
 * in the local SQLite database.
 *
 * All SQL is lifted to named constants at file top.
 */

import type { StoredAccount } from './types';

// ---------------------------------------------------------------------------
// SQL constants
// ---------------------------------------------------------------------------

const SQL_UPSERT_ACCOUNT = `
  INSERT INTO accounts
    (author_id_hash, platform, first_seen_at, last_seen_at, obs_count, followers, following, location)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(author_id_hash) DO UPDATE SET
    last_seen_at = excluded.last_seen_at,
    followers    = COALESCE(excluded.followers, accounts.followers),
    following    = COALESCE(excluded.following, accounts.following),
    location     = COALESCE(excluded.location, accounts.location)
`;

const SQL_FIND_BY_ID =
  'SELECT * FROM accounts WHERE author_id_hash = ?';

const SQL_INCREMENT_OBS_COUNT = `
  UPDATE accounts
    SET obs_count = obs_count + 1, last_seen_at = ?
  WHERE author_id_hash = ?
`;

// ---------------------------------------------------------------------------
// Driver interface (compatible with both LocalSQLiteStore and SqliteDriver)
// ---------------------------------------------------------------------------

interface Driver {
  run(sql: string, params?: unknown[]): Promise<void>;
  query<T extends object>(sql: string, params?: unknown[]): Promise<T[]>;
}

// ---------------------------------------------------------------------------
// Repository
// ---------------------------------------------------------------------------

export class AccountRepo {
  constructor(private readonly driver: Driver) {}

  async upsert(account: StoredAccount): Promise<void> {
    await this.driver.run(SQL_UPSERT_ACCOUNT, [
      account.author_id_hash,
      account.platform,
      account.first_seen_at,
      account.last_seen_at,
      account.obs_count,
      account.followers ?? null,
      account.following ?? null,
      account.location ?? null,
    ]);
  }

  async findById(authorIdHash: string): Promise<StoredAccount | null> {
    const rows = await this.driver.query<StoredAccount>(SQL_FIND_BY_ID, [authorIdHash]);
    return rows[0] ?? null;
  }

  async incrementObsCount(authorIdHash: string): Promise<void> {
    await this.driver.run(SQL_INCREMENT_OBS_COUNT, [
      new Date().toISOString(),
      authorIdHash,
    ]);
  }
}
