import type { SqliteDriver } from './driver';

const migrations = import.meta.glob('./migrations/*.sql', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

async function ensureMigrationsTable(db: SqliteDriver): Promise<void> {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS _schema_migrations (
      filename   TEXT PRIMARY KEY,
      applied_at INTEGER NOT NULL
    ) STRICT;
  `);
}

export async function listAppliedMigrations(db: SqliteDriver): Promise<string[]> {
  await ensureMigrationsTable(db);
  const rows = await db.query<{ filename: string }>(
    'SELECT filename FROM _schema_migrations ORDER BY filename'
  );
  return rows.map((r) => r.filename);
}

export async function runMigrations(db: SqliteDriver): Promise<void> {
  await ensureMigrationsTable(db);
  const applied = new Set(await listAppliedMigrations(db));
  const files = Object.keys(migrations)
    .map((path) => ({ path, filename: path.replace(/^.*\//, '') }))
    .sort((a, b) => a.filename.localeCompare(b.filename));

  for (const { path, filename } of files) {
    if (applied.has(filename)) continue;
    const sql = migrations[path]!;
    await db.exec('BEGIN');
    try {
      await db.exec(sql);
      await db.run('INSERT INTO _schema_migrations (filename, applied_at) VALUES (?, ?)', [
        filename,
        Date.now(),
      ]);
      await db.exec('COMMIT');
    } catch (err) {
      await db.exec('ROLLBACK');
      throw new Error(`Migration ${filename} failed: ${(err as Error).message}`);
    }
  }
}
