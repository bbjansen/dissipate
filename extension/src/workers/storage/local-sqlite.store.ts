// wa-sqlite + OPFS — persistent storage for extension.
// Falls back to in-memory when OPFS is unavailable (JSDOM tests, Safari).
// NOTE: Uses the synchronous WASM build (wa-sqlite.mjs), NOT wa-sqlite-async.mjs.
// Uses exec() callback pattern for parameterless queries.
import SQLiteESMFactory from 'wa-sqlite/dist/wa-sqlite.mjs';
import * as SQLite from 'wa-sqlite';

const DB_NAME = 'dissipate.db';

const SCHEMA_SQL = `
PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=ON;

CREATE TABLE IF NOT EXISTS accounts (
  author_id_hash TEXT PRIMARY KEY,
  platform       TEXT NOT NULL,
  first_seen_at  TEXT NOT NULL,
  last_seen_at   TEXT NOT NULL,
  obs_count      INTEGER NOT NULL DEFAULT 0,
  followers      INTEGER,
  following      INTEGER,
  location       TEXT
) STRICT;

CREATE TABLE IF NOT EXISTS observations (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  platform              TEXT NOT NULL,
  post_id_hash          TEXT NOT NULL,
  author_id_hash        TEXT NOT NULL REFERENCES accounts(author_id_hash),
  observed_at           TEXT NOT NULL,
  obs_type              TEXT NOT NULL,
  text_hash             TEXT NOT NULL,
  text_length           INTEGER NOT NULL,
  text_excerpt          TEXT,
  language              TEXT,
  likes                 INTEGER NOT NULL DEFAULT 0,
  reposts               INTEGER NOT NULL DEFAULT 0,
  replies               INTEGER NOT NULL DEFAULT 0,
  quotes                INTEGER NOT NULL DEFAULT 0,
  views                 INTEGER NOT NULL DEFAULT 0,
  bookmarks             INTEGER NOT NULL DEFAULT 0,
  has_url               INTEGER NOT NULL DEFAULT 0,
  has_media             INTEGER NOT NULL DEFAULT 0,
  media_count           INTEGER NOT NULL DEFAULT 0,
  hashtags_json         TEXT NOT NULL DEFAULT '[]',
  urls_hashed_json      TEXT NOT NULL DEFAULT '[]',
  cascade_depth         INTEGER NOT NULL DEFAULT 0,
  reply_to_id_hash      TEXT,
  repost_of_id_hash     TEXT,
  conversation_id       TEXT,
  source_app            TEXT,
  possibly_sensitive    INTEGER NOT NULL DEFAULT 0,
  media_keys_json       TEXT NOT NULL DEFAULT '[]',
  media_urls_json       TEXT NOT NULL DEFAULT '[]',
  account_creation_date TEXT,
  followers             INTEGER,
  following             INTEGER,
  location              TEXT,
  bot_score             REAL,
  session_id            TEXT NOT NULL,
  created_at            TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_observations_post_hash
  ON observations(platform, post_id_hash);

CREATE INDEX IF NOT EXISTS idx_observations_author_time
  ON observations(author_id_hash, observed_at);

CREATE INDEX IF NOT EXISTS idx_observations_text_hash
  ON observations(text_hash, observed_at);

-- Debug-only identity map: stores hash→raw_handle mappings
-- Only populated when debug mode is enabled. Used to unmask
-- pseudonymized accounts for algorithm verification in dev.
CREATE TABLE IF NOT EXISTS debug_identity_map (
  hash       TEXT PRIMARY KEY,
  raw_value  TEXT NOT NULL,
  field_type TEXT NOT NULL,  -- 'author' | 'post' | 'url'
  platform   TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;
`;

type SQLiteCompatibleType = string | number | bigint | Uint8Array | null;
type SQLiteAPI = ReturnType<typeof SQLite.Factory>;

export class LocalSQLiteStore {
  private sqlite: SQLiteAPI | null = null;
  private db: number | null = null;

  isReady(): boolean {
    return this.db !== null;
  }

  /** Static factory — creates and initializes a store in one call. */
  static async open(): Promise<LocalSQLiteStore> {
    const store = new LocalSQLiteStore();
    await store.initialize();
    return store;
  }

  async initialize(): Promise<void> {
    const module = await SQLiteESMFactory();
    this.sqlite = SQLite.Factory(module);

    // Use OPFS-backed VFS when available; fall back to in-memory (JSDOM, Safari).
    if (
      typeof navigator !== 'undefined' &&
      navigator.storage &&
      typeof navigator.storage.getDirectory === 'function'
    ) {
      try {
        const { OriginPrivateFileSystemVFS } = await import(
          'wa-sqlite/src/examples/OriginPrivateFileSystemVFS.js'
        );
        const vfs = new OriginPrivateFileSystemVFS();
        this.sqlite.vfs_register(vfs, true);
      } catch {
        // OPFS VFS registration failed; continue with in-memory default
      }
    }

    this.db = await this.sqlite.open_v2(DB_NAME);
    await this.runSchema(SCHEMA_SQL);
    await this.runMigrations();
  }

  private async runMigrations(): Promise<void> {
    // Add automation_score column if it doesn't exist
    try {
      await this.runSchema(`ALTER TABLE accounts ADD COLUMN automation_score REAL`);
    } catch {
      // Column already exists -- expected after first migration
    }

    // Add coordination_score column if it doesn't exist
    try {
      await this.runSchema(`ALTER TABLE accounts ADD COLUMN coordination_score REAL`);
    } catch {
      // Column already exists -- expected after first migration
    }
  }

  async query<T extends object>(sql: string, params: unknown[] = []): Promise<T[]> {
    if (!this.sqlite || this.db === null) throw new Error('Store not initialized');

    if (params.length === 0) {
      // Use exec() callback for parameterless queries
      const results: T[] = [];
      await this.sqlite.exec(this.db, sql, (row, columns) => {
        const obj: Record<string, unknown> = {};
        columns.forEach((col, i) => { obj[col] = row[i]; });
        results.push(obj as T);
      });
      return results;
    }

    // Parameterized path: statements() iterator manages statement lifecycle
    const results: T[] = [];
    for await (const stmt of this.sqlite.statements(this.db, sql)) {
      for (const key of params.keys()) {
        this.sqlite.bind(stmt, key + 1, params[key] as SQLiteCompatibleType);
      }
      const colCount = this.sqlite.column_count(stmt);
      const columns: string[] = [];
      for (let i = 0; i < colCount; i++) columns.push(this.sqlite.column_name(stmt, i));
      while ((await this.sqlite.step(stmt)) === SQLite.SQLITE_ROW) {
        const obj: Record<string, unknown> = {};
        for (let i = 0; i < colCount; i++) obj[columns[i]!] = this.sqlite.column(stmt, i);
        results.push(obj as T);
      }
    }
    return results;
  }

  private async runSchema(sql: string): Promise<void> {
    if (!this.sqlite || this.db === null) throw new Error('Store not initialized');
    await this.sqlite.exec(this.db, sql);
  }

  async exec(sql: string): Promise<void> {
    if (!this.sqlite || this.db === null) throw new Error('Store not initialized');
    await this.sqlite.exec(this.db, sql);
  }

  async run(sql: string, params: unknown[] = []): Promise<void> {
    if (!this.sqlite || this.db === null) throw new Error('Store not initialized');
    for await (const stmt of this.sqlite.statements(this.db, sql)) {
      for (const key of params.keys()) {
        this.sqlite.bind(stmt, key + 1, params[key] as SQLiteCompatibleType);
      }
      await this.sqlite.step(stmt);
    }
  }

  async close(): Promise<void> {
    if (this.sqlite && this.db !== null) {
      await this.sqlite.close(this.db);
      this.db = null;
    }
  }
}
