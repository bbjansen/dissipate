import { describe, expect, it, vi } from 'vitest';
import {
  CAMPAIGN_DETAIL_PANELS,
  CAMPAIGN_DETAIL_PRESETS,
  CAMPAIGN_DETAIL_DEFAULT_PRESET,
  buildCampaignDetailPreset,
} from './campaign-detail.workspace';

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

describe('campaign-detail.workspace', () => {
  it('every panel declares a size', () => {
    for (const p of CAMPAIGN_DETAIL_PANELS) expect(['small', 'medium', 'large']).toContain(p.size);
  });

  it('exposes 5 presets (4 narratives + all-widgets)', () => {
    expect(CAMPAIGN_DETAIL_PRESETS.map((p) => p.key).sort()).toEqual([
      'all-widgets',
      'how-serious',
      'what-is-this-campaign',
      'what-to-do',
      'who-is-involved',
    ]);
  });

  it('default preset is what-is-this-campaign', () => {
    expect(CAMPAIGN_DETAIL_DEFAULT_PRESET).toBe('what-is-this-campaign');
  });

  it('all-widgets is in advanced group', () => {
    expect(CAMPAIGN_DETAIL_PRESETS.find((p) => p.key === 'all-widgets')?.group).toBe('advanced');
  });

  it('what-is-this-campaign adds summary, threat, evidence, network', () => {
    const api = stubApi();
    buildCampaignDetailPreset(api as any, 'what-is-this-campaign');
    expect(api.ids.sort()).toEqual([
      'campaign-evidence',
      'campaign-network',
      'campaign-summary',
      'campaign-threat',
    ]);
  });

  it('how-serious adds threat, confidence, tactics, signals', () => {
    const api = stubApi();
    buildCampaignDetailPreset(api as any, 'how-serious');
    expect(api.ids.sort()).toEqual([
      'campaign-confidence',
      'campaign-signals',
      'campaign-tactics',
      'campaign-threat',
    ]);
  });

  it('who-is-involved adds network, evidence, related, overlap', () => {
    const api = stubApi();
    buildCampaignDetailPreset(api as any, 'who-is-involved');
    expect(api.ids.sort()).toEqual([
      'campaign-evidence',
      'campaign-network',
      'campaign-overlap',
      'campaign-related',
    ]);
  });

  it('what-to-do adds workflow, ioc, summary, evidence', () => {
    const api = stubApi();
    buildCampaignDetailPreset(api as any, 'what-to-do');
    expect(api.ids.sort()).toEqual([
      'campaign-evidence',
      'campaign-ioc',
      'campaign-summary',
      'campaign-workflow',
    ]);
  });

  it('all-widgets adds every registered panel', () => {
    const api = stubApi();
    buildCampaignDetailPreset(api as any, 'all-widgets');
    expect(api.ids.sort()).toEqual(CAMPAIGN_DETAIL_PANELS.map((p) => p.id).sort());
  });
});
