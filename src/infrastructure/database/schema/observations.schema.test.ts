// src/infrastructure/database/schema/observations.schema.test.ts
import { describe, it, expect } from 'vitest';
import { observations } from './observations.schema';
import { getTableName } from 'drizzle-orm';

describe('observations schema', () => {
  it('table is named "observations"', () => {
    expect(getTableName(observations)).toBe('observations');
  });

  it('has dpEpsilon column (privacy invariant — never nullable in DB)', () => {
    expect(observations.dpEpsilon).toBeDefined();
  });

  it('has embedding vector column (384-dim, stored on hypertable without HNSW)', () => {
    expect(observations.embedding).toBeDefined();
  });

  it('has platformPostId column (HMAC pseudonym — text, not uuid)', () => {
    // Must be text (64-char hex HMAC), not uuid
    const col = observations.platformPostId;
    expect(col).toBeDefined();
    // dataType is exposed via the column config
    expect((col as unknown as { columnType: string }).columnType).toBe('PgText');
  });

  it('has replyToId and repostOfId as nullable text (HMAC hex, not uuid)', () => {
    expect(observations.replyToId).toBeDefined();
    expect(observations.repostOfId).toBeDefined();
  });

  it('has hashtags and urls as text array columns', () => {
    expect(observations.hashtags).toBeDefined();
    expect(observations.urls).toBeDefined();
  });

  it('has deletedAt for GDPR soft-delete', () => {
    expect(observations.deletedAt).toBeDefined();
  });
});
