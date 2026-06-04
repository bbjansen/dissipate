import { describe, expect, it, vi } from 'vitest';
import {
  INVESTIGATION_DETAIL_PANELS,
  INVESTIGATION_DETAIL_PRESETS,
  INVESTIGATION_DETAIL_DEFAULT_PRESET,
  buildInvestigationDetailPreset,
} from './investigation-detail.workspace';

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

describe('investigation-detail.workspace', () => {
  it('every panel declares a size', () => {
    for (const p of INVESTIGATION_DETAIL_PANELS)
      expect(['small', 'medium', 'large']).toContain(p.size);
  });

  it('exposes 4 presets', () => {
    expect(INVESTIGATION_DETAIL_PRESETS.map((p) => p.key).sort()).toEqual([
      'all-widgets',
      'case-overview',
      'evidence-gathered',
      'write-up',
    ]);
  });

  it('default preset is evidence-gathered', () => {
    expect(INVESTIGATION_DETAIL_DEFAULT_PRESET).toBe('evidence-gathered');
  });

  it('evidence-gathered adds evidence-board, notes, timeline', () => {
    const api = stubApi();
    buildInvestigationDetailPreset(api as any, 'evidence-gathered');
    expect(api.ids.sort()).toEqual([
      'evidence-board',
      'investigation-notes',
      'investigation-timeline',
    ]);
  });

  it('case-overview adds summary, timeline, actions', () => {
    const api = stubApi();
    buildInvestigationDetailPreset(api as any, 'case-overview');
    expect(api.ids.sort()).toEqual([
      'investigation-actions',
      'investigation-summary',
      'investigation-timeline',
    ]);
  });

  it('write-up adds notes, evidence-board, summary', () => {
    const api = stubApi();
    buildInvestigationDetailPreset(api as any, 'write-up');
    expect(api.ids.sort()).toEqual([
      'evidence-board',
      'investigation-notes',
      'investigation-summary',
    ]);
  });

  it('all-widgets adds every registered panel', () => {
    const api = stubApi();
    buildInvestigationDetailPreset(api as any, 'all-widgets');
    expect(api.ids.sort()).toEqual(INVESTIGATION_DETAIL_PANELS.map((p) => p.id).sort());
  });
});
