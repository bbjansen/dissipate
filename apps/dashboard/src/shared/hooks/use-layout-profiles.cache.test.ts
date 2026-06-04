import { beforeEach, describe, expect, it } from 'vitest';
import { MAX_PROFILE_CACHE_BYTES, STORAGE_KEY, persistToStorage } from './use-layout-profiles.hook';

interface LayoutProfile {
  id: string;
  user_id: string | null;
  name: string;
  page: string;
  layout_type: string;
  layout_data: unknown;
  is_default: boolean;
  is_shared: boolean;
  role_default: string | null;
  created_at: string;
  updated_at: string;
}

interface LayoutProfilesResponse {
  user: LayoutProfile[];
  defaults: LayoutProfile[];
  shared: LayoutProfile[];
}

function readCache(): Record<string, LayoutProfilesResponse> {
  const raw = localStorage.getItem(STORAGE_KEY);
  return raw ? JSON.parse(raw) : {};
}

function makeProfile(id: string, page: string): LayoutProfile {
  return {
    id,
    user_id: 'u1',
    name: `Profile ${id}`,
    page,
    layout_type: 'grid',
    layout_data: { panels: [{ id: 'p1', x: 0, y: 0, w: 4, h: 4 }] },
    is_default: false,
    is_shared: false,
    role_default: null,
    created_at: '2026-06-01T00:00:00Z',
    updated_at: '2026-06-01T00:00:00Z',
  };
}

function makeResponse(id: string, page: string, padBytes = 0): LayoutProfilesResponse {
  const profile = makeProfile(id, page);
  // Pad the layout_data with a large string blob so we can push the cache
  // over its byte budget quickly without writing thousands of pages.
  if (padBytes > 0) {
    profile.layout_data = {
      panels: [{ id: 'p1', x: 0, y: 0, w: 4, h: 4 }],
      padding: 'x'.repeat(padBytes),
    };
  }
  return {
    user: [profile],
    defaults: [],
    shared: [],
  };
}

describe('persistToStorage LRU cache', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('evicts oldest entries when serialized size exceeds the cap', () => {
    // Pick a padding size that guarantees a handful of pages overflows the
    // 1MB cap. ~300KB per entry => 4+ entries forces eviction.
    const padBytes = Math.floor(MAX_PROFILE_CACHE_BYTES / 3);

    persistToStorage('page-a', makeResponse('a', 'page-a', padBytes));
    persistToStorage('page-b', makeResponse('b', 'page-b', padBytes));
    persistToStorage('page-c', makeResponse('c', 'page-c', padBytes));
    // The fourth write pushes total over MAX_PROFILE_CACHE_BYTES, which
    // should evict the oldest (page-a) until the blob fits.
    persistToStorage('page-d', makeResponse('d', 'page-d', padBytes));

    const cache = readCache();
    const keys = Object.keys(cache);

    expect(keys).not.toContain('page-a');
    expect(keys).toContain('page-d');
    // Final serialized blob must respect the cap.
    expect(localStorage.getItem(STORAGE_KEY)!.length).toBeLessThanOrEqual(MAX_PROFILE_CACHE_BYTES);
  });

  it('moves a re-written pageId to the end of the LRU order (touch)', () => {
    persistToStorage('page-a', makeResponse('a', 'page-a'));
    persistToStorage('page-b', makeResponse('b', 'page-b'));
    persistToStorage('page-c', makeResponse('c', 'page-c'));

    // Re-write page-a — its position should jump from oldest to newest.
    persistToStorage('page-a', makeResponse('a2', 'page-a'));

    const order = Object.keys(readCache());
    expect(order).toEqual(['page-b', 'page-c', 'page-a']);

    // Sanity: the value for page-a is the latest (id 'a2').
    const cache = readCache();
    expect(cache['page-a'].user[0].id).toBe('a2');
  });
});
