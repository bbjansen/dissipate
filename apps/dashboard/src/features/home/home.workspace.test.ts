import { describe, expect, it, vi } from 'vitest';
import { HOME_PANELS, HOME_PRESETS, HOME_DEFAULT_PRESET, buildHomePreset } from './home.workspace';

function stubApi() {
  const ids: string[] = [];
  return {
    addPanel: vi.fn((opts: any) => {
      ids.push(opts.id);
      return { id: opts.id };
    }),
    ids,
  };
}

describe('home.workspace', () => {
  it('every panel declares a size', () => {
    for (const p of HOME_PANELS) expect(['small', 'medium', 'large']).toContain(p.size);
  });

  it('exposes 5 presets', () => {
    expect(HOME_PRESETS.map((p) => p.key).sort()).toEqual([
      'all-widgets',
      'is-my-feed-safe',
      'pipeline-health',
      'threat-landscape',
      'worst-actors',
    ]);
  });

  it('default preset is threat-landscape', () => {
    expect(HOME_DEFAULT_PRESET).toBe('threat-landscape');
  });

  it('threat-landscape adds kpi-cards, risk-matrix, recent-alerts, insights, campaign-heatmap', () => {
    const api = stubApi();
    buildHomePreset(api as any, 'threat-landscape');
    expect(api.ids.sort()).toEqual([
      'campaign-heatmap',
      'insights',
      'kpi-cards',
      'recent-alerts',
      'risk-matrix',
    ]);
  });

  it('worst-actors adds top-suspicious, risk-matrix, score-distribution, campaign-heatmap', () => {
    const api = stubApi();
    buildHomePreset(api as any, 'worst-actors');
    expect(api.ids.sort()).toEqual([
      'campaign-heatmap',
      'risk-matrix',
      'score-distribution',
      'top-suspicious',
    ]);
  });

  it('pipeline-health adds kpi-cards, collector-health, throughput, recent-alerts', () => {
    const api = stubApi();
    buildHomePreset(api as any, 'pipeline-health');
    expect(api.ids.sort()).toEqual([
      'collector-health',
      'kpi-cards',
      'recent-alerts',
      'throughput',
    ]);
  });

  it('is-my-feed-safe adds personal-threat, recent-alerts, insights, score-distribution', () => {
    const api = stubApi();
    buildHomePreset(api as any, 'is-my-feed-safe');
    expect(api.ids.sort()).toEqual([
      'insights',
      'personal-threat',
      'recent-alerts',
      'score-distribution',
    ]);
  });

  it('all-widgets adds every registered panel', () => {
    const api = stubApi();
    buildHomePreset(api as any, 'all-widgets');
    expect(api.ids.sort()).toEqual(HOME_PANELS.map((p) => p.id).sort());
  });
});
