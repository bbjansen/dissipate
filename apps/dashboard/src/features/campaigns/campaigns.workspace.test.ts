import { describe, expect, it, vi } from 'vitest';
import {
  CAMPAIGNS_PANELS,
  CAMPAIGNS_PRESETS,
  CAMPAIGNS_DEFAULT_PRESET,
  buildCampaignsPreset,
} from './campaigns.workspace';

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

describe('campaigns.workspace', () => {
  it('every panel declares a size', () => {
    for (const p of CAMPAIGNS_PANELS) expect(['small', 'medium', 'large']).toContain(p.size);
  });
  it('exposes 4 presets', () => {
    expect(CAMPAIGNS_PRESETS.map((p) => p.key).sort()).toEqual([
      'all-widgets',
      'campaign-landscape',
      'tactics-dominate',
      'what-campaigns-exist',
    ]);
  });
  it('default preset is what-campaigns-exist', () => {
    expect(CAMPAIGNS_DEFAULT_PRESET).toBe('what-campaigns-exist');
  });
  it('what-campaigns-exist adds filters + list', () => {
    const api = stubApi();
    buildCampaignsPreset(api as any, 'what-campaigns-exist');
    expect(api.ids.sort()).toEqual(['campaign-filters', 'campaign-list']);
  });
  it('campaign-landscape adds bubbles, list, deep-analysis', () => {
    const api = stubApi();
    buildCampaignsPreset(api as any, 'campaign-landscape');
    expect(api.ids.sort()).toEqual(['campaign-bubbles', 'campaign-deep-analysis', 'campaign-list']);
  });
  it('tactics-dominate adds tactic-matrix, coordination-radar, list', () => {
    const api = stubApi();
    buildCampaignsPreset(api as any, 'tactics-dominate');
    expect(api.ids.sort()).toEqual([
      'campaign-coordination-radar',
      'campaign-list',
      'campaign-tactic-matrix',
    ]);
  });
  it('all-widgets adds every panel', () => {
    const api = stubApi();
    buildCampaignsPreset(api as any, 'all-widgets');
    expect(api.ids.sort()).toEqual(CAMPAIGNS_PANELS.map((p) => p.id).sort());
  });
});
