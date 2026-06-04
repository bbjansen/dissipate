import { buildGraphologyGraph } from './network.util';

const graphDto = {
  nodes: [
    {
      id: 'n1',
      pseudonym: 'user_a1b2',
      coordination_score: 0.8,
      automation_score: 0.3,
      platform: 'twitter',
    },
    {
      id: 'n2',
      pseudonym: 'user_c3d4',
      coordination_score: 0.6,
      automation_score: 0.7,
      platform: 'facebook',
    },
  ],
  edges: [{ id: 'e1', source: 'n1', target: 'n2', type: 'co_timing' as const, weight: 0.9 }],
};

describe('buildGraphologyGraph', () => {
  it('creates a MultiGraph with correct node and edge count', () => {
    const graph = buildGraphologyGraph(graphDto);
    expect(graph.order).toBe(2);
    expect(graph.size).toBe(1);
  });

  it('sets node attributes from dto', () => {
    const graph = buildGraphologyGraph(graphDto);
    const attrs = graph.getNodeAttributes('n1');
    expect(attrs.coordination_score).toBe(0.8);
    expect(attrs.automation_score).toBe(0.3);
    expect(attrs.platform).toBe('twitter');
  });

  it('sets edge type attribute from dto', () => {
    const graph = buildGraphologyGraph(graphDto);
    const attrs = graph.getEdgeAttributes('e1');
    expect(attrs.type).toBe('co_timing');
    expect(attrs.weight).toBe(0.9);
  });
});
