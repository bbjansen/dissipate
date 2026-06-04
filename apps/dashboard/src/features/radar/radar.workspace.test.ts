import { describe, expect, it, vi } from 'vitest';
import {
  RADAR_PANELS,
  RADAR_PRESETS,
  RADAR_DEFAULT_PRESET,
  buildRadarPreset,
} from './radar.workspace';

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

describe('radar.workspace', () => {
  it('every panel declares a size', () => {
    for (const p of RADAR_PANELS) expect(['small', 'medium', 'large']).toContain(p.size);
  });

  it('exposes 5 presets', () => {
    expect(RADAR_PRESETS.map((p) => p.key).sort()).toEqual([
      'all-widgets',
      'network-healthy',
      'scan-status',
      'what-watching',
      'whats-spiking',
    ]);
  });

  it('default preset is whats-spiking', () => {
    expect(RADAR_DEFAULT_PRESET).toBe('whats-spiking');
  });

  it('whats-spiking adds summary, trends, alerts, watchlists', () => {
    const api = stubApi();
    buildRadarPreset(api as any, 'whats-spiking');
    expect(api.ids.sort()).toEqual([
      'radar-alerts',
      'radar-summary',
      'radar-trends',
      'radar-watchlists',
    ]);
  });

  it('network-healthy adds network-health, summary, scan-status, quarantine', () => {
    const api = stubApi();
    buildRadarPreset(api as any, 'network-healthy');
    expect(api.ids.sort()).toEqual([
      'radar-network-health',
      'radar-quarantine',
      'radar-scan-status',
      'radar-summary',
    ]);
  });

  it('what-watching adds watchlists, trends, alerts', () => {
    const api = stubApi();
    buildRadarPreset(api as any, 'what-watching');
    expect(api.ids.sort()).toEqual(['radar-alerts', 'radar-trends', 'radar-watchlists']);
  });

  it('scan-status adds scan-status, summary, network-health, scan-history', () => {
    const api = stubApi();
    buildRadarPreset(api as any, 'scan-status');
    expect(api.ids.sort()).toEqual([
      'radar-network-health',
      'radar-scan-history',
      'radar-scan-status',
      'radar-summary',
    ]);
  });

  it('all-widgets adds every registered panel', () => {
    const api = stubApi();
    buildRadarPreset(api as any, 'all-widgets');
    expect(api.ids.sort()).toEqual(RADAR_PANELS.map((p) => p.id).sort());
  });
});
