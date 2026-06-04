import { describe, expect, it, vi } from 'vitest';
import {
  NETWORK_PANELS,
  NETWORK_PRESETS,
  NETWORK_DEFAULT_PRESET,
  buildNetworkPreset,
} from './network.workspace';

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

describe('network.workspace', () => {
  it('every panel declares a size', () => {
    for (const p of NETWORK_PANELS) expect(['small', 'medium', 'large']).toContain(p.size);
  });
  it('exposes 5 presets', () => {
    expect(NETWORK_PRESETS.map((p) => p.key).sort()).toEqual([
      'all-widgets',
      'connection-paths',
      'most-connected',
      'network-evolved',
      'topology',
    ]);
  });
  it('default preset is topology', () => {
    expect(NETWORK_DEFAULT_PRESET).toBe('topology');
  });
  it('topology adds graph, stats, legend', () => {
    const api = stubApi();
    buildNetworkPreset(api as any, 'topology');
    expect(api.ids.sort()).toEqual(['network-graph', 'network-legend', 'network-stats']);
  });
  it('most-connected adds graph, top-edges, neighborhood', () => {
    const api = stubApi();
    buildNetworkPreset(api as any, 'most-connected');
    expect(api.ids.sort()).toEqual(['network-graph', 'network-neighborhood', 'network-top-edges']);
  });
  it('connection-paths adds graph, path-finder, neighborhood', () => {
    const api = stubApi();
    buildNetworkPreset(api as any, 'connection-paths');
    expect(api.ids.sort()).toEqual([
      'network-graph',
      'network-neighborhood',
      'network-path-finder',
    ]);
  });
  it('network-evolved adds graph, time-slider, stats', () => {
    const api = stubApi();
    buildNetworkPreset(api as any, 'network-evolved');
    expect(api.ids.sort()).toEqual(['network-graph', 'network-stats', 'network-time-slider']);
  });
  it('all-widgets adds every panel', () => {
    const api = stubApi();
    buildNetworkPreset(api as any, 'all-widgets');
    expect(api.ids.sort()).toEqual(NETWORK_PANELS.map((p) => p.id).sort());
  });
});
