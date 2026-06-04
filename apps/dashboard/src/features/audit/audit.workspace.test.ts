import { describe, expect, it, vi } from 'vitest';
import {
  AUDIT_PANELS,
  AUDIT_PRESETS,
  AUDIT_DEFAULT_PRESET,
  buildAuditPreset,
} from './audit.workspace';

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

describe('audit.workspace', () => {
  it('every panel declares a size', () => {
    for (const p of AUDIT_PANELS) expect(['small', 'medium', 'large']).toContain(p.size);
  });
  it('exposes 4 presets', () => {
    expect(AUDIT_PRESETS.map((p) => p.key).sort()).toEqual([
      'actions-dominate',
      'all-widgets',
      'most-active',
      'what-happened',
    ]);
  });
  it('default preset is what-happened', () => {
    expect(AUDIT_DEFAULT_PRESET).toBe('what-happened');
  });
  it('what-happened adds log, timeline, actions', () => {
    const api = stubApi();
    buildAuditPreset(api as any, 'what-happened');
    expect(api.ids.sort()).toEqual(['audit-actions', 'audit-log', 'audit-timeline']);
  });
  it('most-active adds actors, log, actions, timeline', () => {
    const api = stubApi();
    buildAuditPreset(api as any, 'most-active');
    expect(api.ids.sort()).toEqual([
      'audit-actions',
      'audit-actors',
      'audit-log',
      'audit-timeline',
    ]);
  });
  it('actions-dominate adds actions, timeline, actors, log', () => {
    const api = stubApi();
    buildAuditPreset(api as any, 'actions-dominate');
    expect(api.ids.sort()).toEqual([
      'audit-actions',
      'audit-actors',
      'audit-log',
      'audit-timeline',
    ]);
  });
  it('all-widgets adds every panel', () => {
    const api = stubApi();
    buildAuditPreset(api as any, 'all-widgets');
    expect(api.ids.sort()).toEqual(AUDIT_PANELS.map((p) => p.id).sort());
  });
});
