import { describe, expect, it, vi } from 'vitest';
import {
  ACCOUNTS_PANELS,
  ACCOUNTS_PRESETS,
  ACCOUNTS_DEFAULT_PRESET,
  buildAccountsPreset,
} from './accounts.workspace';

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

describe('accounts.workspace', () => {
  it('every panel declares a size', () => {
    for (const p of ACCOUNTS_PANELS) expect(['small', 'medium', 'large']).toContain(p.size);
  });
  it('exposes 3 presets', () => {
    expect(ACCOUNTS_PRESETS.map((p) => p.key).sort()).toEqual([
      'all-widgets',
      'browse-accounts',
      'risk-distribution',
    ]);
  });
  it('default preset is browse-accounts', () => {
    expect(ACCOUNTS_DEFAULT_PRESET).toBe('browse-accounts');
  });
  it('browse-accounts adds filters and table', () => {
    const api = stubApi();
    buildAccountsPreset(api as any, 'browse-accounts');
    expect(api.ids.sort()).toEqual(['account-filters', 'account-table']);
  });
  it('risk-distribution adds scatter, heatmap, filters, table', () => {
    const api = stubApi();
    buildAccountsPreset(api as any, 'risk-distribution');
    expect(api.ids.sort()).toEqual([
      'account-filters',
      'account-scatter-plot',
      'account-table',
      'score-heatmap',
    ]);
  });
  it('all-widgets adds every panel', () => {
    const api = stubApi();
    buildAccountsPreset(api as any, 'all-widgets');
    expect(api.ids.sort()).toEqual(ACCOUNTS_PANELS.map((p) => p.id).sort());
  });
});
