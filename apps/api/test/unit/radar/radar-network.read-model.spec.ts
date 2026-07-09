import { describe, expect, it, vi } from 'vitest';
import { RadarNetworkReadModel } from '../../../src/app/modules/radar/radar-network.read-model';

function buildDeps(
  overrides: {
    coverage?: unknown;
    summary?: unknown;
    observedCount?: number;
    latestScan?: unknown;
  } = {}
) {
  const graphQuery = {
    getScanCoverage: vi.fn(async () => ({
      total_network_size: 150,
      total_followers: 100,
      total_following: 50,
      scanned_count: 30,
      scanned_followers: 20,
      scanned_following: 10,
      scan_coverage_pct: 20,
      ...(overrides.coverage as object),
    })),
    getGraphSummary: vi.fn(async () => ({
      followers_count: 100,
      following_count: 50,
      flagged_count: 4,
      ...(overrides.summary as object),
    })),
  };
  const scanRepo = {
    countObservedAccounts: vi.fn(async () => overrides.observedCount ?? 0),
    findLatestForUser: vi.fn(async () => overrides.latestScan ?? null),
  };
  return { graphQuery, scanRepo };
}

describe('RadarNetworkReadModel', () => {
  it('takes the larger of graph-sync coverage and observed footprint for scanned_count', async () => {
    const { graphQuery, scanRepo } = buildDeps({ observedCount: 475 });
    const model = new RadarNetworkReadModel(graphQuery as never, scanRepo as never);
    const state = await model.getNetworkState('u-1');
    expect(state.scanned_count).toBe(475);
    expect(state.total_network_size).toBe(150);
    expect(state.followers_count).toBe(100);
  });

  it('uses the latest completed scan threat count for flagged_count', async () => {
    const { graphQuery, scanRepo } = buildDeps({
      latestScan: { status: 'complete', threats_found: 9 },
    });
    const model = new RadarNetworkReadModel(graphQuery as never, scanRepo as never);
    const state = await model.getNetworkState('u-1');
    expect(state.flagged_count).toBe(9);
  });

  it('falls back to graph-summary flagged_count when no scan has completed', async () => {
    const { graphQuery, scanRepo } = buildDeps({
      latestScan: { status: 'pending', threats_found: 0 },
    });
    const model = new RadarNetworkReadModel(graphQuery as never, scanRepo as never);
    const state = await model.getNetworkState('u-1');
    expect(state.flagged_count).toBe(4);
  });
});
