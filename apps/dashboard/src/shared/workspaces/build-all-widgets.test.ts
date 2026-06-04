import { describe, expect, it, vi } from 'vitest';
import { buildAllWidgets } from './build-all-widgets';
import type { PanelDefinition } from '@/shared/components/panel-catalog-drawer';

function stubApi() {
  const calls: Array<{ id: string; position?: { referencePanel: string; direction: string } }> = [];
  return {
    addPanel: vi.fn((opts: any) => {
      calls.push({ id: opts.id, position: opts.position });
      return { id: opts.id };
    }),
    calls,
  };
}

const panels: PanelDefinition[] = [
  { id: 'big-graph', title: 'Graph', description: '', category: '', icon: 'square', size: 'large' },
  { id: 'big-feed', title: 'Feed', description: '', category: '', icon: 'square', size: 'large' },
  { id: 'med-heat', title: 'Heat', description: '', category: '', icon: 'square', size: 'medium' },
  {
    id: 'med-chart',
    title: 'Chart',
    description: '',
    category: '',
    icon: 'square',
    size: 'medium',
  },
  { id: 'small-1', title: 'S1', description: '', category: '', icon: 'square', size: 'small' },
  { id: 'small-2', title: 'S2', description: '', category: '', icon: 'square', size: 'small' },
  { id: 'small-3', title: 'S3', description: '', category: '', icon: 'square', size: 'small' },
  { id: 'small-4', title: 'S4', description: '', category: '', icon: 'square', size: 'small' },
];

describe('buildAllWidgets', () => {
  it('adds every panel exactly once', () => {
    const api = stubApi();
    buildAllWidgets(api as any, panels);
    const ids = api.calls.map((c) => c.id).sort();
    expect(ids).toEqual([
      'big-feed',
      'big-graph',
      'med-chart',
      'med-heat',
      'small-1',
      'small-2',
      'small-3',
      'small-4',
    ]);
  });

  it('places the first large widget as a root (no referencePanel)', () => {
    const api = stubApi();
    buildAllWidgets(api as any, panels);
    const firstLarge = api.calls.find((c) => c.id === 'big-graph');
    expect(firstLarge?.position).toBeUndefined();
  });

  it('places mediums to the right of the large stack', () => {
    const api = stubApi();
    buildAllWidgets(api as any, panels);
    const firstMedium = api.calls.find((c) => c.id === 'med-heat');
    expect(firstMedium?.position?.direction).toBe('right');
  });

  it('omits any panel without a size', () => {
    const api = stubApi();
    const withMissing = [
      ...panels,
      { id: 'no-size', title: 'X', description: '', category: '', icon: 'square' } as any,
    ];
    buildAllWidgets(api as any, withMissing);
    const ids = api.calls.map((c) => c.id);
    expect(ids).not.toContain('no-size');
  });

  it('works when only small widgets are present', () => {
    const api = stubApi();
    buildAllWidgets(
      api as any,
      panels.filter((p) => p.size === 'small')
    );
    const ids = api.calls.map((c) => c.id).sort();
    expect(ids).toEqual(['small-1', 'small-2', 'small-3', 'small-4']);
  });

  it('works when only one panel is present', () => {
    const api = stubApi();
    buildAllWidgets(api as any, [panels[0]]);
    expect(api.calls).toHaveLength(1);
    expect(api.calls[0].id).toBe('big-graph');
    expect(api.calls[0].position).toBeUndefined();
  });

  // ---------------------------------------------------------------------------
  // Ordering + anchor tests (Finding 7 regression coverage)
  // ---------------------------------------------------------------------------

  it('lays out 6 small panels with sequential row anchors', () => {
    const sixSmalls: PanelDefinition[] = [
      { id: 's1', title: 'S1', description: '', category: '', icon: 'square', size: 'small' },
      { id: 's2', title: 'S2', description: '', category: '', icon: 'square', size: 'small' },
      { id: 's3', title: 'S3', description: '', category: '', icon: 'square', size: 'small' },
      { id: 's4', title: 'S4', description: '', category: '', icon: 'square', size: 'small' },
      { id: 's5', title: 'S5', description: '', category: '', icon: 'square', size: 'small' },
      { id: 's6', title: 'S6', description: '', category: '', icon: 'square', size: 'small' },
    ];
    const api = stubApi();
    buildAllWidgets(api as any, sixSmalls);

    expect(api.calls.map((c) => c.id)).toEqual(['s1', 's2', 's3', 's4', 's5', 's6']);

    // Row 0: s1 root, s2 right-of s1, s3 right-of s2
    expect(api.calls[0].position).toBeUndefined();
    expect(api.calls[1].position).toEqual({ referencePanel: 's1', direction: 'right' });
    expect(api.calls[2].position).toEqual({ referencePanel: 's2', direction: 'right' });

    // Row 1: s4 below s1 (rowStart of row 0), s5 right-of s4, s6 right-of s5
    expect(api.calls[3].position).toEqual({ referencePanel: 's1', direction: 'below' });
    expect(api.calls[4].position).toEqual({ referencePanel: 's4', direction: 'right' });
    expect(api.calls[5].position).toEqual({ referencePanel: 's5', direction: 'right' });
  });

  it('lays out 4 medium panels with sequential row anchors next to large', () => {
    const fourMediums: PanelDefinition[] = [
      { id: 'big', title: 'Big', description: '', category: '', icon: 'square', size: 'large' },
      { id: 'm1', title: 'M1', description: '', category: '', icon: 'square', size: 'medium' },
      { id: 'm2', title: 'M2', description: '', category: '', icon: 'square', size: 'medium' },
      { id: 'm3', title: 'M3', description: '', category: '', icon: 'square', size: 'medium' },
      { id: 'm4', title: 'M4', description: '', category: '', icon: 'square', size: 'medium' },
    ];
    const api = stubApi();
    buildAllWidgets(api as any, fourMediums);

    expect(api.calls.map((c) => c.id)).toEqual(['big', 'm1', 'm2', 'm3', 'm4']);

    // m1 right-of large anchor
    expect(api.calls[1].position).toEqual({ referencePanel: 'big', direction: 'right' });
    // Row 0: m2 right-of m1
    expect(api.calls[2].position).toEqual({ referencePanel: 'm1', direction: 'right' });
    // Row 1: m3 below m1 (rowStart), m4 right-of m3
    expect(api.calls[3].position).toEqual({ referencePanel: 'm1', direction: 'below' });
    expect(api.calls[4].position).toEqual({ referencePanel: 'm3', direction: 'right' });
  });

  it('mixed layout: large stack left, medium block middle, small block right', () => {
    const mixed: PanelDefinition[] = [
      { id: 'L1', title: 'L1', description: '', category: '', icon: 'square', size: 'large' },
      { id: 'L2', title: 'L2', description: '', category: '', icon: 'square', size: 'large' },
      { id: 'M1', title: 'M1', description: '', category: '', icon: 'square', size: 'medium' },
      { id: 'M2', title: 'M2', description: '', category: '', icon: 'square', size: 'medium' },
      { id: 'M3', title: 'M3', description: '', category: '', icon: 'square', size: 'medium' },
      { id: 'S1', title: 'S1', description: '', category: '', icon: 'square', size: 'small' },
      { id: 'S2', title: 'S2', description: '', category: '', icon: 'square', size: 'small' },
      { id: 'S3', title: 'S3', description: '', category: '', icon: 'square', size: 'small' },
      { id: 'S4', title: 'S4', description: '', category: '', icon: 'square', size: 'small' },
    ];
    const api = stubApi();
    buildAllWidgets(api as any, mixed);

    expect(api.calls.map((c) => c.id)).toEqual([
      'L1',
      'L2',
      'M1',
      'M2',
      'M3',
      'S1',
      'S2',
      'S3',
      'S4',
    ]);

    // Large stack: L1 root, L2 below L1
    expect(api.calls[0].position).toBeUndefined();
    expect(api.calls[1].position).toEqual({ referencePanel: 'L1', direction: 'below' });

    // Medium block anchored right of last large (L2).
    // M1 right-of L2, M2 right-of M1 (within row), M3 below M1 (new row anchored on rowStart).
    expect(api.calls[2].position).toEqual({ referencePanel: 'L2', direction: 'right' });
    expect(api.calls[3].position).toEqual({ referencePanel: 'M1', direction: 'right' });
    expect(api.calls[4].position).toEqual({ referencePanel: 'M1', direction: 'below' });

    // Small block anchored right of first medium of the medium block (M1).
    // S1 right-of M1, S2 right-of S1, S3 right-of S2, S4 below S1 (rowStart).
    expect(api.calls[5].position).toEqual({ referencePanel: 'M1', direction: 'right' });
    expect(api.calls[6].position).toEqual({ referencePanel: 'S1', direction: 'right' });
    expect(api.calls[7].position).toEqual({ referencePanel: 'S2', direction: 'right' });
    expect(api.calls[8].position).toEqual({ referencePanel: 'S1', direction: 'below' });
  });

  it('every position.referencePanel is added by an earlier call in the same builder run', () => {
    const api = stubApi();
    buildAllWidgets(api as any, panels);
    const seen = new Set<string>();
    for (const c of api.calls) {
      if (c.position?.referencePanel) {
        expect(seen.has(c.position.referencePanel)).toBe(true);
      }
      seen.add(c.id);
    }
  });
});
