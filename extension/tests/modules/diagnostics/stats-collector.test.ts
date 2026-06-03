import { describe, it, expect, vi } from 'vitest';

import { collectDebugStats } from '../../../src/modules/diagnostics/stats-collector';
import type { StatsDeps } from '../../../src/modules/diagnostics/stats-collector';

function makeDeps(overrides: Partial<StatsDeps> = {}): StatsDeps {
  return {
    getUniqueAuthorCount: vi.fn().mockResolvedValue(42),
    getDuplicateObservationCount: vi.fn().mockResolvedValue(3),
    getTotalDbRows: vi.fn().mockResolvedValue(1000),
    isHmacKeyPresent: vi.fn().mockResolvedValue(true),
    getCollectorHash: vi.fn().mockResolvedValue('abc123'),
    getApiBaseUrl: vi.fn().mockResolvedValue('https://api.dissipate.app'),
    getLastUploadError: vi.fn().mockResolvedValue(null),
    getStorageBytes: vi.fn().mockResolvedValue(4096),
    ...overrides,
  };
}

describe('collectDebugStats', () => {
  it('collects all fields from injected deps', async () => {
    const deps = makeDeps();
    const stats = await collectDebugStats(deps);

    expect(stats.uniqueAuthors).toBe(42);
    expect(stats.duplicateObservations).toBe(3);
    expect(stats.dbSizeRows).toBe(1000);
    expect(stats.hmacKeyPresent).toBe(true);
    expect(stats.collectorHashFull).toBe('abc123');
    expect(stats.apiBaseUrl).toBe('https://api.dissipate.app');
    expect(stats.lastUploadError).toBeNull();
    expect(stats.storageBytes).toBe(4096);
  });

  it('calls all dep methods exactly once', async () => {
    const deps = makeDeps();
    await collectDebugStats(deps);

    expect(deps.getUniqueAuthorCount).toHaveBeenCalledOnce();
    expect(deps.getDuplicateObservationCount).toHaveBeenCalledOnce();
    expect(deps.getTotalDbRows).toHaveBeenCalledOnce();
    expect(deps.isHmacKeyPresent).toHaveBeenCalledOnce();
    expect(deps.getCollectorHash).toHaveBeenCalledOnce();
    expect(deps.getApiBaseUrl).toHaveBeenCalledOnce();
    expect(deps.getLastUploadError).toHaveBeenCalledOnce();
    expect(deps.getStorageBytes).toHaveBeenCalledOnce();
  });

  it('reflects a missing HMAC key', async () => {
    const deps = makeDeps({ isHmacKeyPresent: vi.fn().mockResolvedValue(false) });
    const stats = await collectDebugStats(deps);
    expect(stats.hmacKeyPresent).toBe(false);
  });

  it('reflects a null collector hash', async () => {
    const deps = makeDeps({ getCollectorHash: vi.fn().mockResolvedValue(null) });
    const stats = await collectDebugStats(deps);
    expect(stats.collectorHashFull).toBeNull();
  });

  it('reflects an upload error', async () => {
    const deps = makeDeps({
      getLastUploadError: vi.fn().mockResolvedValue('Network error: timeout'),
    });
    const stats = await collectDebugStats(deps);
    expect(stats.lastUploadError).toBe('Network error: timeout');
  });

  it('reflects zero storage bytes', async () => {
    const deps = makeDeps({ getStorageBytes: vi.fn().mockResolvedValue(0) });
    const stats = await collectDebugStats(deps);
    expect(stats.storageBytes).toBe(0);
  });

  it('reflects zero counts for empty database', async () => {
    const deps = makeDeps({
      getUniqueAuthorCount: vi.fn().mockResolvedValue(0),
      getDuplicateObservationCount: vi.fn().mockResolvedValue(0),
      getTotalDbRows: vi.fn().mockResolvedValue(0),
    });
    const stats = await collectDebugStats(deps);
    expect(stats.uniqueAuthors).toBe(0);
    expect(stats.duplicateObservations).toBe(0);
    expect(stats.dbSizeRows).toBe(0);
  });
});
