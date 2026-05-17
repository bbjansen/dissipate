import { describe, it, expect, vi } from 'vitest';
// Test the migration ordering logic, not DB connectivity
import { getMigrationOrder } from './migrate.js';

describe('getMigrationOrder', () => {
  it('returns drizzle before timescaledb DDL', () => {
    const order = getMigrationOrder();
    const drizzleIdx = order.indexOf('drizzle');
    const tsdbIdx    = order.indexOf('timescaledb-ddl');
    expect(drizzleIdx).toBeLessThan(tsdbIdx);
  });

  it('all stages are present', () => {
    const order = getMigrationOrder();
    expect(order).toContain('drizzle');
    expect(order).toContain('timescaledb-ddl');
    expect(order).toContain('pgvector-indexes');
  });
});
