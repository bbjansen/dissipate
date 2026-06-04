import { describe, expect, it, vi } from 'vitest';
import {
  ACTIVITY_PANELS,
  ACTIVITY_PRESETS,
  ACTIVITY_DEFAULT_PRESET,
  buildActivityPreset,
} from './activity.workspace';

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

describe('activity.workspace', () => {
  it('every panel declares a size', () => {
    for (const p of ACTIVITY_PANELS) expect(['small', 'medium', 'large']).toContain(p.size);
  });

  it('exposes 5 presets', () => {
    expect(ACTIVITY_PRESETS.map((p) => p.key).sort()).toEqual([
      'all-widgets',
      'narratives-evolving',
      'pipeline-healthy',
      'whats-happening-now',
      'where-is-threat',
    ]);
  });

  it('default preset is whats-happening-now', () => {
    expect(ACTIVITY_DEFAULT_PRESET).toBe('whats-happening-now');
  });

  it('whats-happening-now adds activity-feed, threat-gauge, threat-levels, tactic-frequency, narrative-categories', () => {
    const api = stubApi();
    buildActivityPreset(api as any, 'whats-happening-now');
    expect(api.ids.sort()).toEqual([
      'activity-feed',
      'narrative-categories',
      'tactic-frequency',
      'threat-gauge',
      'threat-levels',
    ]);
  });

  it('narratives-evolving adds narrative-timeline, narrative-categories, tactic-heatmap, tactic-frequency, activity-feed', () => {
    const api = stubApi();
    buildActivityPreset(api as any, 'narratives-evolving');
    expect(api.ids.sort()).toEqual([
      'activity-feed',
      'narrative-categories',
      'narrative-timeline',
      'tactic-frequency',
      'tactic-heatmap',
    ]);
  });

  it('where-is-threat adds threat-map, threat-gauge, threat-levels, tactic-frequency', () => {
    const api = stubApi();
    buildActivityPreset(api as any, 'where-is-threat');
    expect(api.ids.sort()).toEqual([
      'tactic-frequency',
      'threat-gauge',
      'threat-levels',
      'threat-map',
    ]);
  });

  it('pipeline-healthy adds pipeline-kanban, threat-gauge, activity-feed', () => {
    const api = stubApi();
    buildActivityPreset(api as any, 'pipeline-healthy');
    expect(api.ids.sort()).toEqual(['activity-feed', 'pipeline-kanban', 'threat-gauge']);
  });

  it('all-widgets adds every registered panel', () => {
    const api = stubApi();
    buildActivityPreset(api as any, 'all-widgets');
    expect(api.ids.sort()).toEqual(ACTIVITY_PANELS.map((p) => p.id).sort());
  });
});
