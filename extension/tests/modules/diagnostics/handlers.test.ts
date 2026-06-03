import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  handleGetDebugStats,
  handleGetAuditLog,
  handleResolveHandle,
  handleResolveHandlesBulk,
  handleUpdateBadge,
  diagnosticsHandlers,
  defineHandlers,
} from '../../../src/modules/diagnostics/handlers';
import type { StatsDeps } from '../../../src/modules/diagnostics/stats-collector';
import { _resetForTest, initHandleResolver, registerMapping } from '../../../src/modules/diagnostics/handle-resolver';

// ---------------------------------------------------------------------------
// chrome.action stub
// ---------------------------------------------------------------------------
beforeEach(() => {
  _resetForTest();
  const chromeMock = globalThis.chrome as Record<string, unknown>;
  chromeMock['action'] = {
    setBadgeText: vi.fn(),
    setBadgeBackgroundColor: vi.fn(),
  };
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeDeps(overrides: Partial<StatsDeps> = {}): StatsDeps {
  return {
    getUniqueAuthorCount: vi.fn().mockResolvedValue(10),
    getDuplicateObservationCount: vi.fn().mockResolvedValue(0),
    getTotalDbRows: vi.fn().mockResolvedValue(500),
    isHmacKeyPresent: vi.fn().mockResolvedValue(true),
    getCollectorHash: vi.fn().mockResolvedValue('hash_abc'),
    getApiBaseUrl: vi.fn().mockResolvedValue('https://api.dissipate.app'),
    getLastUploadError: vi.fn().mockResolvedValue(null),
    getStorageBytes: vi.fn().mockResolvedValue(2048),
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// GET_DEBUG_STATS
// ---------------------------------------------------------------------------

describe('handleGetDebugStats', () => {
  it('returns a DebugStats snapshot when all deps succeed', async () => {
    const deps = makeDeps();
    const result = await handleGetDebugStats({ deps });

    expect(result.error).toBeUndefined();
    expect(result.data).toMatchObject({
      uniqueAuthors: 10,
      duplicateObservations: 0,
      dbSizeRows: 500,
      hmacKeyPresent: true,
      collectorHashFull: 'hash_abc',
      apiBaseUrl: 'https://api.dissipate.app',
      lastUploadError: null,
      storageBytes: 2048,
    });
  });

  it('returns an error string when a dep rejects', async () => {
    const deps = makeDeps({
      getUniqueAuthorCount: vi.fn().mockRejectedValue(new Error('DB unavailable')),
    });
    const result = await handleGetDebugStats({ deps });
    expect(result.error).toContain('DB unavailable');
    expect(result.data).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// GET_AUDIT_LOG
// ---------------------------------------------------------------------------

describe('handleGetAuditLog', () => {
  const sampleEvents = [
    {
      post_id_hash: 'p1',
      rule_id: 'r1',
      rule_type: 'keyword',
      action: 'hide',
      matched_value: 'spam',
      created_at: '2026-06-01T00:00:00.000Z',
    },
  ];

  it('returns events from the injected queryAuditEvents function', async () => {
    const queryAuditEvents = vi.fn().mockResolvedValue(sampleEvents);
    const result = await handleGetAuditLog({
      since: '2026-05-31T00:00:00.000Z',
      queryAuditEvents,
    });

    expect(result.error).toBeUndefined();
    expect(result.data).toEqual(sampleEvents);
    expect(queryAuditEvents).toHaveBeenCalledWith('2026-05-31T00:00:00.000Z', 100);
  });

  it('respects a custom limit', async () => {
    const queryAuditEvents = vi.fn().mockResolvedValue([]);
    await handleGetAuditLog({ since: '2026-01-01T00:00:00.000Z', limit: 25, queryAuditEvents });
    expect(queryAuditEvents).toHaveBeenCalledWith('2026-01-01T00:00:00.000Z', 25);
  });

  it('returns an error when the query rejects', async () => {
    const queryAuditEvents = vi.fn().mockRejectedValue(new Error('Query failed'));
    const result = await handleGetAuditLog({
      since: '2026-01-01T00:00:00.000Z',
      queryAuditEvents,
    });
    expect(result.error).toContain('Query failed');
  });
});

// ---------------------------------------------------------------------------
// RESOLVE_HANDLE
// ---------------------------------------------------------------------------

describe('handleResolveHandle', () => {
  it('returns null for an unknown hash', async () => {
    await initHandleResolver();
    const result = await handleResolveHandle({ hashedId: 'unknown_hash' });
    expect(result.data).toBeNull();
    expect(result.error).toBeUndefined();
  });

  it('returns the screen name for a registered hash', async () => {
    await initHandleResolver();
    registerMapping('known_hash', 'KnownUser');

    const result = await handleResolveHandle({ hashedId: 'known_hash' });
    expect(result.data).toBe('knownuser');
  });
});

// ---------------------------------------------------------------------------
// RESOLVE_HANDLES_BULK
// ---------------------------------------------------------------------------

describe('handleResolveHandlesBulk', () => {
  it('returns an empty object when no hashes are registered', async () => {
    await initHandleResolver();
    const result = await handleResolveHandlesBulk({ hashedIds: ['h1', 'h2'] });
    expect(result.data).toEqual({});
    expect(result.error).toBeUndefined();
  });

  it('returns only entries that are registered', async () => {
    await initHandleResolver();
    registerMapping('h1', 'user_one');
    registerMapping('h2', 'user_two');

    const result = await handleResolveHandlesBulk({ hashedIds: ['h1', 'h2', 'h_missing'] });
    expect(result.data).toEqual({ h1: 'user_one', h2: 'user_two' });
  });
});

// ---------------------------------------------------------------------------
// UPDATE_BADGE
// ---------------------------------------------------------------------------

describe('handleUpdateBadge', () => {
  it('clears the badge for count 0 and returns the BadgeState', async () => {
    const result = await handleUpdateBadge({ count: 0 });

    expect(result.error).toBeUndefined();
    expect(result.data).toMatchObject({ count: 0 });

    const action = (globalThis.chrome as Record<string, unknown>)['action'] as Record<string, ReturnType<typeof vi.fn>>;
    expect(action['setBadgeText']).toHaveBeenCalledWith({ text: '' });
    expect(action['setBadgeBackgroundColor']).not.toHaveBeenCalled();
  });

  it('sets the badge for a positive count', async () => {
    const result = await handleUpdateBadge({ count: 5 });

    expect(result.data).toMatchObject({ count: 5, color: '#f59e0b' });

    const action = (globalThis.chrome as Record<string, unknown>)['action'] as Record<string, ReturnType<typeof vi.fn>>;
    expect(action['setBadgeText']).toHaveBeenCalledWith({ text: '5' });
    expect(action['setBadgeBackgroundColor']).toHaveBeenCalled();
  });

  it('shows 99+ for counts above 99', async () => {
    await handleUpdateBadge({ count: 200 });

    const action = (globalThis.chrome as Record<string, unknown>)['action'] as Record<string, ReturnType<typeof vi.fn>>;
    expect(action['setBadgeText']).toHaveBeenCalledWith({ text: '99+' });
  });
});

// ---------------------------------------------------------------------------
// diagnosticsHandlers map
// ---------------------------------------------------------------------------

describe('diagnosticsHandlers', () => {
  it('exposes the expected handler keys', () => {
    const keys = Object.keys(diagnosticsHandlers);
    expect(keys).toContain('GET_DEBUG_STATS');
    expect(keys).toContain('GET_AUDIT_LOG');
    expect(keys).toContain('RESOLVE_HANDLE');
    expect(keys).toContain('RESOLVE_HANDLES_BULK');
    expect(keys).toContain('UPDATE_BADGE');
  });
});

// ---------------------------------------------------------------------------
// defineHandlers shim
// ---------------------------------------------------------------------------

describe('defineHandlers', () => {
  it('returns the same map object it receives', () => {
    const map = {
      MY_MESSAGE: async (_payload: unknown) => ({ data: 'ok' }),
    };
    const result = defineHandlers(map);
    expect(result).toBe(map);
  });
});
