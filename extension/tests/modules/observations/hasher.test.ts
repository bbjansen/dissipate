import { describe, it, expect, beforeAll } from 'vitest';

import { pseudonymize, hashId, hashText } from '../../../src/modules/observations/hasher';
import type { RawObservation } from '../../../src/modules/observations/types';
import { importHmacKey, exportHmacKeyBytes } from '../../../src/shared/crypto/hmac';

const HMAC_ALGORITHM = { name: 'HMAC', hash: 'SHA-256' } as const;

/** Creates an extractable HMAC key suitable for export/import round-trips in tests. */
async function makeExtractableKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey(HMAC_ALGORITHM, /* extractable */ true, [
    'sign',
  ]) as Promise<CryptoKey>;
}

function makeRaw(overrides: Partial<RawObservation> = {}): RawObservation {
  return {
    platform: 'x_twitter',
    platform_post_id: 'post-111',
    platform_author_id: 'Alice',
    observed_at: '2026-06-01T10:00:00.000Z',
    obs_type: 'post',
    raw_text: 'Hello world! #test',
    text_length: 18,
    likes: 42,
    reposts: 7,
    replies: 3,
    quotes: 1,
    views: 1000,
    bookmarks: 5,
    hashtags: ['test'],
    urls: [],
    media_count: 0,
    has_url: false,
    has_media: false,
    cascade_depth: 0,
    collector_session_id: 'session-abc',
    ...overrides,
  };
}

describe('hashId', () => {
  let key: CryptoKey;

  beforeAll(async () => {
    const extractableKey = await makeExtractableKey();
    const bytes = await exportHmacKeyBytes(extractableKey);
    key = await importHmacKey(bytes);
  });

  it('returns 64-char hex string', async () => {
    const hash = await hashId('user123', key);
    expect(hash).toHaveLength(64);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('normalizes to lowercase before hashing', async () => {
    const h1 = await hashId('Alice', key);
    const h2 = await hashId('alice', key);
    expect(h1).toBe(h2);
  });

  it('produces different hashes for different inputs', async () => {
    const h1 = await hashId('alice', key);
    const h2 = await hashId('bob', key);
    expect(h1).not.toBe(h2);
  });

  it('is deterministic', async () => {
    const h1 = await hashId('alice', key);
    const h2 = await hashId('alice', key);
    expect(h1).toBe(h2);
  });
});

describe('hashText', () => {
  it('returns 64-char hex SHA-256', async () => {
    const hash = await hashText('hello world');
    expect(hash).toHaveLength(64);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('is deterministic', async () => {
    const h1 = await hashText('same text');
    const h2 = await hashText('same text');
    expect(h1).toBe(h2);
  });

  it('produces different hashes for different text', async () => {
    const h1 = await hashText('foo');
    const h2 = await hashText('bar');
    expect(h1).not.toBe(h2);
  });
});

describe('pseudonymize', () => {
  let key: CryptoKey;

  beforeAll(async () => {
    const extractableKey = await makeExtractableKey();
    const bytes = await exportHmacKeyBytes(extractableKey);
    key = await importHmacKey(bytes);
  });

  it('produces a StoredObservation with 64-char hashes', async () => {
    const stored = await pseudonymize(makeRaw(), key);
    expect(stored.post_id_hash).toHaveLength(64);
    expect(stored.author_id_hash).toHaveLength(64);
    expect(stored.text_hash).toHaveLength(64);
  });

  it('normalizes author_id to lowercase before hashing', async () => {
    const raw1 = makeRaw({ platform_author_id: 'Alice' });
    const raw2 = makeRaw({ platform_author_id: 'alice' });
    const s1 = await pseudonymize(raw1, key);
    const s2 = await pseudonymize(raw2, key);
    expect(s1.author_id_hash).toBe(s2.author_id_hash);
  });

  it('sets text_excerpt to first 280 chars of raw_text', async () => {
    const longText = 'a'.repeat(400);
    const stored = await pseudonymize(makeRaw({ raw_text: longText, text_length: 400 }), key);
    expect(stored.text_excerpt).toHaveLength(280);
  });

  it('sets bot_score to null', async () => {
    const stored = await pseudonymize(makeRaw(), key);
    expect(stored.bot_score).toBeNull();
  });

  it('carries reply_to_id_hash when raw has reply_to_id', async () => {
    const stored = await pseudonymize(makeRaw({ reply_to_id: 'parent-post-99' }), key);
    expect(stored.reply_to_id_hash).toHaveLength(64);
  });

  it('sets reply_to_id_hash to null when raw has no reply_to_id', async () => {
    const raw = makeRaw();
    // reply_to_id is optional — omit it entirely to avoid exactOptionalPropertyTypes conflict
    delete (raw as { reply_to_id?: string }).reply_to_id;
    const stored = await pseudonymize(raw, key);
    expect(stored.reply_to_id_hash).toBeNull();
  });

  it('maps urls to urls_hashed array', async () => {
    const stored = await pseudonymize(
      makeRaw({ urls: ['https://example.com', 'https://other.com'] }),
      key
    );
    expect(stored.urls_hashed).toHaveLength(2);
    for (const h of stored.urls_hashed) {
      expect(h).toHaveLength(64);
    }
  });

  it('preserves session_id from collector_session_id', async () => {
    const stored = await pseudonymize(makeRaw({ collector_session_id: 'my-session' }), key);
    expect(stored.session_id).toBe('my-session');
  });
});
