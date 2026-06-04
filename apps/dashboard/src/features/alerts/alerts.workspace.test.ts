import { describe, expect, it, vi } from 'vitest';
import {
  ALERTS_PANELS,
  ALERTS_PRESETS,
  ALERTS_DEFAULT_PRESET,
  buildAlertsPreset,
} from './alerts.workspace';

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

describe('alerts.workspace', () => {
  it('every panel declares a size', () => {
    for (const p of ALERTS_PANELS) expect(['small', 'medium', 'large']).toContain(p.size);
  });

  it('exposes 4 presets', () => {
    expect(ALERTS_PRESETS.map((p) => p.key).sort()).toEqual([
      'alerts-trending',
      'all-widgets',
      'needs-attention',
      'response-speed',
    ]);
  });

  it('default preset is needs-attention', () => {
    expect(ALERTS_DEFAULT_PRESET).toBe('needs-attention');
  });

  it('needs-attention adds alert-filters, alert-feed, alert-stats, alert-geographic', () => {
    const api = stubApi();
    buildAlertsPreset(api as any, 'needs-attention');
    expect(api.ids.sort()).toEqual([
      'alert-feed',
      'alert-filters',
      'alert-geographic',
      'alert-stats',
    ]);
  });

  it('alerts-trending adds timeline, stats, geographic, response, feed', () => {
    const api = stubApi();
    buildAlertsPreset(api as any, 'alerts-trending');
    expect(api.ids.sort()).toEqual([
      'alert-feed',
      'alert-geographic',
      'alert-response',
      'alert-stats',
      'alert-timeline',
    ]);
  });

  it('response-speed adds response, stats, feed', () => {
    const api = stubApi();
    buildAlertsPreset(api as any, 'response-speed');
    expect(api.ids.sort()).toEqual(['alert-feed', 'alert-response', 'alert-stats']);
  });

  it('all-widgets adds every registered panel', () => {
    const api = stubApi();
    buildAlertsPreset(api as any, 'all-widgets');
    expect(api.ids.sort()).toEqual(ALERTS_PANELS.map((p) => p.id).sort());
  });
});
