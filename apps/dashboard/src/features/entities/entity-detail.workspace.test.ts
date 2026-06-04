import { describe, expect, it, vi } from 'vitest';
import {
  ENTITY_DETAIL_PANELS,
  ENTITY_DETAIL_PRESETS,
  ENTITY_DETAIL_DEFAULT_PRESET,
  buildEntityDetailPreset,
} from './entity-detail.workspace';

function stubApi() {
  const ids: string[] = [];
  const calls: Array<{ id: string; position?: any }> = [];
  return {
    addPanel: vi.fn((opts: any) => {
      ids.push(opts.id);
      calls.push({ id: opts.id, position: opts.position });
      return { id: opts.id };
    }),
    ids,
    calls,
  };
}

/**
 * Regression guard for Finding 14: `.sort()`-based id assertions mask the
 * real-world Dockview failure where a builder calls `addPanel` with a
 * `referencePanel` whose id has not yet been added — Dockview throws
 * `Cannot find panel with id X` at runtime. This helper walks the recorded
 * calls in order and asserts that every referenced panel was added by an
 * earlier call in the same builder run.
 */
function assertReferencesAreAlreadyAdded(calls: Array<{ id: string; position?: any }>) {
  const seen = new Set<string>();
  for (const c of calls) {
    const ref = c.position?.referencePanel;
    const refId = typeof ref === 'string' ? ref : ref?.id;
    if (refId !== undefined) {
      expect(seen.has(refId)).toBe(true);
    }
    seen.add(c.id);
  }
}

describe('entity-detail.workspace', () => {
  it('every panel declares a size', () => {
    for (const p of ENTITY_DETAIL_PANELS) {
      expect(['small', 'medium', 'large']).toContain(p.size);
    }
  });

  it('exposes the documented narrative + advanced preset keys', () => {
    expect(ENTITY_DETAIL_PRESETS.map((p) => p.key).sort()).toEqual([
      'all-widgets',
      'how-is-it-framed',
      'what-connected-to',
      'who-talks-about-this',
    ]);
  });

  it('default preset is what-connected-to', () => {
    expect(ENTITY_DETAIL_DEFAULT_PRESET).toBe('what-connected-to');
  });

  it('all-widgets preset is in the advanced group', () => {
    const adv = ENTITY_DETAIL_PRESETS.find((p) => p.key === 'all-widgets');
    expect(adv?.group).toBe('advanced');
  });

  it('narrative presets are tagged as group=narrative', () => {
    const narrativeKeys = ['what-connected-to', 'who-talks-about-this', 'how-is-it-framed'];
    for (const key of narrativeKeys) {
      const preset = ENTITY_DETAIL_PRESETS.find((p) => p.key === key);
      expect(preset?.group).toBe('narrative');
    }
  });

  it('what-connected-to adds graph + cooccurrences + type-distribution', () => {
    const api = stubApi();
    buildEntityDetailPreset(api as any, 'what-connected-to');
    expect(api.ids.sort()).toEqual([
      'entity-cooccurrences',
      'entity-graph',
      'entity-type-distribution',
    ]);
  });

  it('who-talks-about-this adds accounts + platforms + mentions', () => {
    const api = stubApi();
    buildEntityDetailPreset(api as any, 'who-talks-about-this');
    expect(api.ids.sort()).toEqual(['entity-accounts', 'entity-mentions', 'entity-platforms']);
  });

  it('how-is-it-framed adds sentiment + tags + cooccurrences', () => {
    const api = stubApi();
    buildEntityDetailPreset(api as any, 'how-is-it-framed');
    expect(api.ids.sort()).toEqual(['entity-cooccurrences', 'entity-sentiment', 'entity-tags']);
  });

  it('all-widgets adds every registered panel', () => {
    const api = stubApi();
    buildEntityDetailPreset(api as any, 'all-widgets');
    expect(api.ids.sort()).toEqual(ENTITY_DETAIL_PANELS.map((p) => p.id).sort());
  });

  it('every preset references only panels that were added by an earlier call', () => {
    for (const preset of ENTITY_DETAIL_PRESETS) {
      const api = stubApi();
      buildEntityDetailPreset(api as any, preset.key);
      assertReferencesAreAlreadyAdded(api.calls);
    }
  });
});
