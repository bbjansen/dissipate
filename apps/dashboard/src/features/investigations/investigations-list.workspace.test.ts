import { describe, expect, it, vi } from 'vitest';
import {
  INVESTIGATIONS_LIST_PANELS,
  INVESTIGATIONS_LIST_PRESETS,
  INVESTIGATIONS_LIST_DEFAULT_PRESET,
  buildInvestigationsListPreset,
} from './investigations-list.workspace';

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

describe('investigations-list.workspace', () => {
  it('every panel declares a size', () => {
    for (const p of INVESTIGATIONS_LIST_PANELS)
      expect(['small', 'medium', 'large']).toContain(p.size);
  });
  it('exposes 3 presets', () => {
    expect(INVESTIGATIONS_LIST_PRESETS.map((p) => p.key).sort()).toEqual([
      'all-widgets',
      'backlog-overview',
      'needs-attention',
    ]);
  });
  it('default preset is needs-attention', () => {
    expect(INVESTIGATIONS_LIST_DEFAULT_PRESET).toBe('needs-attention');
  });
  it('needs-attention adds filters and list', () => {
    const api = stubApi();
    buildInvestigationsListPreset(api as any, 'needs-attention');
    expect(api.ids.sort()).toEqual(['investigation-filters', 'investigation-list']);
  });
  it('backlog-overview adds stats and list', () => {
    const api = stubApi();
    buildInvestigationsListPreset(api as any, 'backlog-overview');
    expect(api.ids.sort()).toEqual(['investigation-list', 'investigation-stats']);
  });
  it('all-widgets adds every panel', () => {
    const api = stubApi();
    buildInvestigationsListPreset(api as any, 'all-widgets');
    expect(api.ids.sort()).toEqual(INVESTIGATIONS_LIST_PANELS.map((p) => p.id).sort());
  });
});
