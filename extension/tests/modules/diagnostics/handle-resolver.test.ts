import { describe, it, expect, beforeEach } from 'vitest';

import {
  initHandleResolver,
  registerMapping,
  resolveHandle,
  resolveHandlesBulk,
  persistMappings,
  getResolverStats,
  _resetForTest,
} from '../../../src/modules/diagnostics/handle-resolver';

// chrome stub provided by tests/setup.ts

beforeEach(() => {
  _resetForTest();
  // Clear the storage key used by the resolver (KV namespace key: shield:hash-to-handle)
  chrome.storage.local.remove('shield:hash-to-handle');
});

describe('initHandleResolver', () => {
  it('loads with an empty map when storage is empty', async () => {
    await initHandleResolver();
    const stats = getResolverStats();
    expect(stats.loaded).toBe(true);
    expect(stats.count).toBe(0);
    expect(stats.dirty).toBe(false);
  });

  it('loads stored mappings from chrome.storage.local', async () => {
    // Pre-populate storage using the KV namespace key
    await new Promise<void>((resolve) =>
      chrome.storage.local.set(
        { 'shield:hash-to-handle': { abc123: 'alice', def456: 'bob' } },
        resolve,
      ),
    );

    await initHandleResolver();
    expect(resolveHandle('abc123')).toBe('alice');
    expect(resolveHandle('def456')).toBe('bob');
  });
});

describe('registerMapping', () => {
  it('returns null for unknown hashes before init', () => {
    // Before init, resolveHandle must return null
    expect(resolveHandle('unknownhash')).toBeNull();
  });

  it('registers a mapping and makes it resolvable', async () => {
    await initHandleResolver();
    registerMapping('hash1', 'Charlie');
    expect(resolveHandle('hash1')).toBe('charlie');
  });

  it('normalises the screen name to lower case', async () => {
    await initHandleResolver();
    registerMapping('hash2', 'UPPERCASE');
    expect(resolveHandle('hash2')).toBe('uppercase');
  });

  it('updates an existing mapping without duplicating insertion order', async () => {
    await initHandleResolver();
    registerMapping('hash3', 'original');
    registerMapping('hash3', 'updated');
    expect(resolveHandle('hash3')).toBe('updated');
    const stats = getResolverStats();
    expect(stats.count).toBe(1);
  });

  it('buffers registrations received before init and merges them after', async () => {
    // Register before init
    registerMapping('early_hash', 'earlyHandle');
    // Resolve should return null (not loaded yet)
    expect(resolveHandle('early_hash')).toBeNull();

    await initHandleResolver();
    // After init the buffered mapping should be available
    expect(resolveHandle('early_hash')).toBe('earlyhandle');
  });

  it('marks the map as dirty after registration', async () => {
    await initHandleResolver();
    expect(getResolverStats().dirty).toBe(false);
    registerMapping('hashX', 'handleX');
    expect(getResolverStats().dirty).toBe(true);
  });

  it('is a no-op for identical (hash, screenName) pairs', async () => {
    await initHandleResolver();
    registerMapping('hash4', 'same');
    const statsBefore = { ...getResolverStats() };
    // Force dirty to false to detect a change
    await persistMappings();

    registerMapping('hash4', 'same');
    expect(getResolverStats().dirty).toBe(false);
    expect(statsBefore.count).toBe(getResolverStats().count);
  });
});

describe('resolveHandle', () => {
  it('returns null before init', () => {
    expect(resolveHandle('anyhash')).toBeNull();
  });

  it('returns null for unknown hashes after init', async () => {
    await initHandleResolver();
    expect(resolveHandle('unknown')).toBeNull();
  });

  it('returns the registered screen name', async () => {
    await initHandleResolver();
    registerMapping('knownhash', 'knownuser');
    expect(resolveHandle('knownhash')).toBe('knownuser');
  });
});

describe('resolveHandlesBulk', () => {
  it('returns an empty map before init', () => {
    const result = resolveHandlesBulk(['h1', 'h2']);
    expect(result.size).toBe(0);
  });

  it('returns only the resolved entries', async () => {
    await initHandleResolver();
    registerMapping('h1', 'user1');
    registerMapping('h2', 'user2');

    const result = resolveHandlesBulk(['h1', 'h2', 'h_unknown']);
    expect(result.size).toBe(2);
    expect(result.get('h1')).toBe('user1');
    expect(result.get('h2')).toBe('user2');
    expect(result.has('h_unknown')).toBe(false);
  });
});

describe('persistMappings', () => {
  it('does nothing when not dirty', async () => {
    await initHandleResolver();
    // No registrations → not dirty → persist should be a no-op
    await persistMappings();
    expect(getResolverStats().dirty).toBe(false);
  });

  it('writes to chrome.storage.local and clears dirty flag', async () => {
    await initHandleResolver();
    registerMapping('persisted_hash', 'saved_user');
    expect(getResolverStats().dirty).toBe(true);

    await persistMappings();
    expect(getResolverStats().dirty).toBe(false);

    // Verify storage was written using the KV namespace key
    const result = await new Promise<Record<string, unknown>>((resolve) =>
      chrome.storage.local.get({ 'shield:hash-to-handle': null }, resolve),
    );
    const stored = result['shield:hash-to-handle'] as Record<string, string>;
    expect(stored['persisted_hash']).toBe('saved_user');
  });
});

describe('getResolverStats', () => {
  it('returns loaded=false count=0 before init', () => {
    const stats = getResolverStats();
    expect(stats.loaded).toBe(false);
    expect(stats.count).toBe(0);
  });

  it('reflects loaded=true and accurate count after init', async () => {
    await initHandleResolver();
    registerMapping('s1', 'u1');
    registerMapping('s2', 'u2');
    const stats = getResolverStats();
    expect(stats.loaded).toBe(true);
    expect(stats.count).toBe(2);
  });
});
