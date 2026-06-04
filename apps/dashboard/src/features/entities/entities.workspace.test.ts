import { describe, expect, it, vi } from 'vitest';
import {
  ENTITIES_PANELS,
  ENTITIES_PRESETS,
  ENTITIES_DEFAULT_PRESET,
  buildEntitiesPreset,
} from './entities.workspace';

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

describe('entities.workspace', () => {
  it('every panel declares a size', () => {
    for (const p of ENTITIES_PANELS) expect(['small', 'medium', 'large']).toContain(p.size);
  });
  it('exposes 2 presets', () => {
    expect(ENTITIES_PRESETS.map((p) => p.key).sort()).toEqual(['all-widgets', 'browse-entities']);
  });
  it('default preset is browse-entities', () => {
    expect(ENTITIES_DEFAULT_PRESET).toBe('browse-entities');
  });
  it('browse-entities adds table + graph', () => {
    const api = stubApi();
    buildEntitiesPreset(api as any, 'browse-entities');
    expect(api.ids.sort()).toEqual(['entity-graph', 'entity-table']);
  });
  it('all-widgets adds every panel', () => {
    const api = stubApi();
    buildEntitiesPreset(api as any, 'all-widgets');
    expect(api.ids.sort()).toEqual(ENTITIES_PANELS.map((p) => p.id).sort());
  });
});
