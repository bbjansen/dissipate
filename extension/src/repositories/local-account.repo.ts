import type { LocalSQLiteStore } from '../workers/storage/local-sqlite.store';
import type { StoredAccount } from '../shared/types/observation.types';

export class LocalAccountRepo {
  constructor(private readonly store: LocalSQLiteStore) {}

  async upsert(account: StoredAccount): Promise<void> {
    await this.store.run(
      `INSERT INTO accounts
         (author_id_hash, platform, first_seen_at, last_seen_at, obs_count, followers, following, location)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(author_id_hash) DO UPDATE SET
         last_seen_at = excluded.last_seen_at,
         followers    = COALESCE(excluded.followers, accounts.followers),
         following    = COALESCE(excluded.following, accounts.following),
         location     = COALESCE(excluded.location, accounts.location)`,
      [
        account.author_id_hash,
        account.platform,
        account.first_seen_at,
        account.last_seen_at,
        account.obs_count,
        account.followers ?? null,
        account.following ?? null,
        account.location ?? null,
      ],
    );
  }

  async findById(authorIdHash: string): Promise<StoredAccount | null> {
    const rows = await this.store.query<StoredAccount>(
      'SELECT * FROM accounts WHERE author_id_hash = ?',
      [authorIdHash],
    );
    return rows[0] ?? null;
  }

  async incrementObsCount(authorIdHash: string): Promise<void> {
    await this.store.run(
      `UPDATE accounts
         SET obs_count = obs_count + 1, last_seen_at = ?
       WHERE author_id_hash = ?`,
      [new Date().toISOString(), authorIdHash],
    );
  }
}
