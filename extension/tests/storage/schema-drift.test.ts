import { describe, it, expect } from 'vitest';

import { openInMemorySqlite } from '../../src/storage/sqlite/driver';
import { runMigrations } from '../../src/storage/sqlite/migration-runner';

const schemas = import.meta.glob('../../src/storage/sqlite/schema/*.sql', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

function normalize(sql: string): string {
  return sql
    .replace(/\s+/g, ' ')
    .replace(/\s*([(),;])\s*/g, '$1')
    .trim()
    .toLowerCase();
}

describe('schema-drift', () => {
  it('migrations produce the same tables as schema/*.sql declares', async () => {
    const db = await openInMemorySqlite();
    await runMigrations(db);
    const rows = await db.query<{ name: string; sql: string }>(
      "SELECT name, sql FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name != '_schema_migrations' ORDER BY name"
    );
    const declared = Object.entries(schemas)
      .map(([path, sql]) => {
        const name = path.replace(/^.*\//, '').replace(/\.sql$/, '');
        return { name, sql: normalize(sql) };
      })
      .sort((a, b) => a.name.localeCompare(b.name));

    const actual = rows
      .map((r) => ({ name: r.name, sql: normalize(r.sql) }))
      .sort((a, b) => a.name.localeCompare(b.name));
    expect(actual.map((a) => a.name)).toEqual(declared.map((d) => d.name));
    // Soft compare body: each declared CREATE TABLE should appear in actual
    for (const d of declared) {
      const a = actual.find((x) => x.name === d.name)!;
      expect(a.sql).toContain(d.sql.replace(/^create table /, 'create table ').split(')')[0]!);
    }
  });
});
