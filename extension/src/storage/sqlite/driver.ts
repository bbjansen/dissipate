// SQLite driver wrapping wa-sqlite.
// openSqlite() uses OPFS when available, falls back to in-memory (JSDOM, Safari).
// openInMemorySqlite() always uses the in-memory VFS (for tests).
import * as SQLite from 'wa-sqlite';
import SQLiteESMFactory from 'wa-sqlite/dist/wa-sqlite.mjs';

const DB_NAME = 'dissipate.db';

type SQLiteCompatibleType = string | number | bigint | Uint8Array | null;
type SQLiteAPI = ReturnType<typeof SQLite.Factory>;

export interface SqliteDriver {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: unknown[]): Promise<void>;
  query<T extends object>(sql: string, params?: unknown[]): Promise<T[]>;
  close(): Promise<void>;
}

function createDriver(sqlite: SQLiteAPI, db: number): SqliteDriver {
  return {
    async exec(sql: string): Promise<void> {
      await sqlite.exec(db, sql);
    },

    async run(sql: string, params: unknown[] = []): Promise<void> {
      for await (const stmt of sqlite.statements(db, sql)) {
        for (const key of params.keys()) {
          sqlite.bind(stmt, key + 1, params[key] as SQLiteCompatibleType);
        }
        await sqlite.step(stmt);
      }
    },

    async query<T extends object>(sql: string, params: unknown[] = []): Promise<T[]> {
      if (params.length === 0) {
        const results: T[] = [];
        await sqlite.exec(db, sql, (row, columns) => {
          const obj: Record<string, unknown> = {};
          columns.forEach((col, i) => {
            obj[col] = row[i];
          });
          results.push(obj as T);
        });
        return results;
      }

      const results: T[] = [];
      for await (const stmt of sqlite.statements(db, sql)) {
        for (const key of params.keys()) {
          sqlite.bind(stmt, key + 1, params[key] as SQLiteCompatibleType);
        }
        const colCount = sqlite.column_count(stmt);
        const columns: string[] = [];
        for (let i = 0; i < colCount; i++) columns.push(sqlite.column_name(stmt, i));
        while ((await sqlite.step(stmt)) === SQLite.SQLITE_ROW) {
          const obj: Record<string, unknown> = {};
          for (let i = 0; i < colCount; i++) obj[columns[i]!] = sqlite.column(stmt, i);
          results.push(obj as T);
        }
      }
      return results;
    },

    async close(): Promise<void> {
      await sqlite.close(db);
    },
  };
}

/** Opens a persistent SQLite database using OPFS when available, falling back to in-memory. */
export async function openSqlite(): Promise<SqliteDriver> {
  const module = await SQLiteESMFactory();
  const sqlite = SQLite.Factory(module);

  if (
    typeof navigator !== 'undefined' &&
    navigator.storage &&
    typeof navigator.storage.getDirectory === 'function'
  ) {
    try {
      const { OriginPrivateFileSystemVFS } =
        await import('wa-sqlite/src/examples/OriginPrivateFileSystemVFS.js');
      const vfs = new OriginPrivateFileSystemVFS();
      sqlite.vfs_register(vfs, true);
    } catch {
      // OPFS VFS registration failed; continue with in-memory default
    }
  }

  const db = await sqlite.open_v2(DB_NAME);
  await applyConnectionPragmas(sqlite, db);
  return createDriver(sqlite, db);
}

/**
 * Connection-level pragmas. These MUST run at open, outside any transaction:
 * `foreign_keys` is per-connection (setting it inside the one-time baseline
 * migration did nothing for later opens), and `journal_mode=WAL` cannot be set
 * inside a transaction at all — that raised "cannot change into wal mode from
 * within a transaction" and failed the whole baseline migration. WAL is also
 * unsupported by the OPFS VFS and pointless here (wa-sqlite is single-connection,
 * non-re-entrant), so we simply enable foreign keys and keep the default journal.
 */
async function applyConnectionPragmas(sqlite: SQLiteAPI, db: number): Promise<void> {
  await sqlite.exec(db, 'PRAGMA foreign_keys = ON;');
}

/** Opens an in-memory SQLite database. Always uses the default VFS — for tests. */
export async function openInMemorySqlite(): Promise<SqliteDriver> {
  const module = await SQLiteESMFactory();
  const sqlite = SQLite.Factory(module);
  const db = await sqlite.open_v2(':memory:');
  await applyConnectionPragmas(sqlite, db);
  return createDriver(sqlite, db);
}
