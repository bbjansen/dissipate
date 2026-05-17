// src/infrastructure/database/connection.test.ts
import { describe, it, expect, afterAll } from 'vitest';
import { getDb, closeDb } from './connection';
import { sql } from 'drizzle-orm';

describe('database connection', () => {
  afterAll(async () => {
    await closeDb();
  });

  it('connects and executes a trivial query', async () => {
    const db = getDb();
    const result = await db.execute(sql`SELECT 1 AS val`);
    expect(result.rows[0]).toEqual({ val: 1 });
  });

  it('getDb() returns the same instance on repeated calls', () => {
    const a = getDb();
    const b = getDb();
    expect(a).toBe(b);
  });
});
