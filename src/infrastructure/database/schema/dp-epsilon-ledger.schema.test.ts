// src/infrastructure/database/schema/dp-epsilon-ledger.schema.test.ts
import { describe, it, expect } from 'vitest';
import { getTableName } from 'drizzle-orm';
import { dpEpsilonLedger } from './dp-epsilon-ledger.schema';
import { collectors } from './collectors.schema';

describe('dp_epsilon_ledger schema (Finding #7)', () => {
  it('table is named dp_epsilon_ledger', () => {
    expect(getTableName(dpEpsilonLedger)).toBe('dp_epsilon_ledger');
  });

  it('has collector_id, day, epsilon_spent, epsilon_cap columns', () => {
    expect(dpEpsilonLedger.collectorId).toBeDefined();
    expect(dpEpsilonLedger.day).toBeDefined();
    expect(dpEpsilonLedger.epsilonSpent).toBeDefined();
    expect(dpEpsilonLedger.epsilonCap).toBeDefined();
  });

  it('has created_at and updated_at audit timestamps', () => {
    expect(dpEpsilonLedger.createdAt).toBeDefined();
    expect(dpEpsilonLedger.updatedAt).toBeDefined();
  });
});

describe('collectors schema additions (Finding #7 + Finding #12)', () => {
  it('has the dp_epsilon_daily_cap nullable override column', () => {
    expect(collectors.dpEpsilonDailyCap).toBeDefined();
  });
  it('has the api_key_lookup_hash column for peppered key lookup', () => {
    expect(collectors.apiKeyLookupHash).toBeDefined();
  });
});
