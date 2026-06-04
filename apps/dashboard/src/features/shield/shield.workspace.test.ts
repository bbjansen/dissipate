import { describe, expect, it, vi } from 'vitest';
import {
  SHIELD_PANELS,
  SHIELD_PRESETS,
  SHIELD_DEFAULT_PRESET,
  buildShieldPreset,
} from './shield.workspace';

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

describe('shield.workspace', () => {
  it('every panel declares a size', () => {
    for (const p of SHIELD_PANELS) expect(['small', 'medium', 'large']).toContain(p.size);
  });

  it('exposes 5 presets', () => {
    expect(SHIELD_PRESETS.map((p) => p.key).sort()).toEqual([
      'all-widgets',
      'configure-and-control',
      'data-picture',
      'is-shield-protecting-me',
      'threats-coming-through',
    ]);
  });

  it('default preset is is-shield-protecting-me', () => {
    expect(SHIELD_DEFAULT_PRESET).toBe('is-shield-protecting-me');
  });

  it('configure-and-control requires tier 2', () => {
    const preset = SHIELD_PRESETS.find((p) => p.key === 'configure-and-control');
    expect(preset?.requiredTier).toBe(2);
  });

  it('non-tier-gated presets have no requiredTier', () => {
    for (const key of ['is-shield-protecting-me', 'threats-coming-through', 'data-picture']) {
      const preset = SHIELD_PRESETS.find((p) => p.key === key);
      expect(preset?.requiredTier).toBeUndefined();
    }
  });

  it('is-shield-protecting-me adds status, health, insights, platforms, timeline, narratives', () => {
    const api = stubApi();
    buildShieldPreset(api as any, 'is-shield-protecting-me');
    expect(api.ids.sort()).toEqual([
      'shield-health',
      'shield-insights',
      'shield-narratives',
      'shield-platforms',
      'shield-status',
      'shield-timeline',
    ]);
  });

  it('threats-coming-through adds threats, accounts, narratives, platforms', () => {
    const api = stubApi();
    buildShieldPreset(api as any, 'threats-coming-through');
    expect(api.ids.sort()).toEqual([
      'shield-accounts',
      'shield-narratives',
      'shield-platforms',
      'shield-threats',
    ]);
  });

  it('data-picture adds status, timeline, platforms, health, insights', () => {
    const api = stubApi();
    buildShieldPreset(api as any, 'data-picture');
    expect(api.ids.sort()).toEqual([
      'shield-health',
      'shield-insights',
      'shield-platforms',
      'shield-status',
      'shield-timeline',
    ]);
  });

  it('configure-and-control adds filters, notifications, network, status', () => {
    const api = stubApi();
    buildShieldPreset(api as any, 'configure-and-control');
    expect(api.ids.sort()).toEqual([
      'shield-filters',
      'shield-network',
      'shield-notifications',
      'shield-status',
    ]);
  });

  it('all-widgets adds every registered panel', () => {
    const api = stubApi();
    buildShieldPreset(api as any, 'all-widgets');
    expect(api.ids.sort()).toEqual(SHIELD_PANELS.map((p) => p.id).sort());
  });
});
