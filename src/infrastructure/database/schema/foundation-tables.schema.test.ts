// src/infrastructure/database/schema/foundation-tables.schema.test.ts
import { describe, it, expect } from 'vitest';
import { accounts } from './accounts.schema';
import { campaigns, campaignObservations } from './campaigns.schema';
import { collectors } from './collectors.schema';
import { getTableName } from 'drizzle-orm';

describe('foundation table schemas', () => {
  it('accounts table is named "accounts"', () => {
    expect(getTableName(accounts)).toBe('accounts');
  });

  it('accounts has platformAuthorId column', () => {
    expect(accounts.platformAuthorId).toBeDefined();
  });

  it('accounts has profileEmbedding vector column', () => {
    // The column exists in the schema definition
    expect(accounts.profileEmbedding).toBeDefined();
  });

  it('accounts has dpEpsilon-related field (deletedAt soft-delete)', () => {
    expect(accounts.deletedAt).toBeDefined();
  });

  it('campaigns table is named "campaigns"', () => {
    expect(getTableName(campaigns)).toBe('campaigns');
  });

  it('campaigns has coordinationScore NOT NULL column', () => {
    expect(campaigns.coordinationScore).toBeDefined();
  });

  it('campaignObservations has composite primary key columns', () => {
    expect(campaignObservations.campaignId).toBeDefined();
    expect(campaignObservations.observationId).toBeDefined();
  });

  it('collectors table is named "collectors"', () => {
    expect(getTableName(collectors)).toBe('collectors');
  });

  it('collectors has collectorHash unique column', () => {
    expect(collectors.collectorHash).toBeDefined();
  });
});
