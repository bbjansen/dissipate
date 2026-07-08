import { describe, expect, it, vi } from 'vitest';
import {
  ACCOUNT_DETAIL_PANELS,
  ACCOUNT_DETAIL_PRESETS,
  ACCOUNT_DETAIL_DEFAULT_PRESET,
  buildAccountDetailPreset,
} from './account-detail.workspace';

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

describe('account-detail.workspace', () => {
  it('every panel declares a size', () => {
    for (const p of ACCOUNT_DETAIL_PANELS) expect(['small', 'medium', 'large']).toContain(p.size);
  });

  it('exposes 5 presets (4 narratives + all-widgets)', () => {
    expect(ACCOUNT_DETAIL_PRESETS.map((p) => p.key).sort()).toEqual([
      'all-widgets',
      'how-they-evolved',
      'is-this-a-threat',
      'what-they-amplify',
      'who-they-coordinate-with',
    ]);
  });

  it('default preset is is-this-a-threat', () => {
    expect(ACCOUNT_DETAIL_DEFAULT_PRESET).toBe('is-this-a-threat');
  });

  it('all-widgets is in advanced group', () => {
    const adv = ACCOUNT_DETAIL_PRESETS.find((p) => p.key === 'all-widgets');
    expect(adv?.group).toBe('advanced');
  });

  it('is-this-a-threat adds threat-profile, score-card, posting-pattern, behavior-fingerprint', () => {
    const api = stubApi();
    buildAccountDetailPreset(api as any, 'is-this-a-threat');
    expect(api.ids.sort()).toEqual([
      'behavior-fingerprint',
      'posting-pattern',
      'score-card',
      'threat-profile',
    ]);
  });

  it('who-they-coordinate-with adds coordination-network, edge-list, campaign-list, network-mini', () => {
    const api = stubApi();
    buildAccountDetailPreset(api as any, 'who-they-coordinate-with');
    expect(api.ids.sort()).toEqual([
      'campaign-list',
      'coordination-network',
      'edge-list',
      'network-mini',
    ]);
  });

  it('what-they-amplify adds narrative-breakdown, tactic-usage, tone-sentiment, hashtag-cloud, observation-timeline', () => {
    const api = stubApi();
    buildAccountDetailPreset(api as any, 'what-they-amplify');
    expect(api.ids.sort()).toEqual([
      'hashtag-cloud',
      'narrative-breakdown',
      'observation-timeline',
      'tactic-usage',
      'tone-sentiment',
    ]);
  });

  it('how-they-evolved adds score-history, engagement-chart, activity-calendar, observation-timeline', () => {
    const api = stubApi();
    buildAccountDetailPreset(api as any, 'how-they-evolved');
    expect(api.ids.sort()).toEqual([
      'activity-calendar',
      'engagement-chart',
      'observation-timeline',
      'score-history',
    ]);
  });

  it('all-widgets adds every registered panel', () => {
    const api = stubApi();
    buildAccountDetailPreset(api as any, 'all-widgets');
    expect(api.ids.sort()).toEqual(ACCOUNT_DETAIL_PANELS.map((p) => p.id).sort());
  });
});
