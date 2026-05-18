import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NetworkController } from '../../../src/app/modules/network/network.controller';

const mockRepo = {
  getGraph: vi.fn(),
};

describe('NetworkController', () => {
  let controller: NetworkController;

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new NetworkController(mockRepo as any);
  });

  it('getGraph delegates to repo.getGraph with params', async () => {
    const graph = {
      nodes: [{ account_id: 'a1', platform_author_id: 'user1' }],
      edges: [{ edge_id: 'e1', source_author_id: 'user1', target_author_id: 'user2', weight: 0.8 }],
    };
    mockRepo.getGraph.mockResolvedValue(graph);

    const result = await controller.getGraph(0.5, 24, 500);

    expect(mockRepo.getGraph).toHaveBeenCalledWith({
      min_weight: 0.5,
      hours: 24,
      limit: 500,
    });
    expect(result).toEqual(graph);
  });

  it('getGraph returns empty graph when no edges found', async () => {
    const emptyGraph = { nodes: [], edges: [] };
    mockRepo.getGraph.mockResolvedValue(emptyGraph);

    const result = await controller.getGraph(0.9, 1, 100);

    expect(mockRepo.getGraph).toHaveBeenCalledWith({
      min_weight: 0.9,
      hours: 1,
      limit: 100,
    });
    expect(result).toEqual(emptyGraph);
  });
});
