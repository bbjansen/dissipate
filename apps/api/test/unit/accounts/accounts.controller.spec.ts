import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { AccountsController } from '../../../src/app/modules/accounts/accounts.controller';

const mockRepo = {
  findAll: vi.fn(),
  findById: vi.fn(),
  getObservations: vi.fn(),
  getEdges: vi.fn(),
  getScoreHistory: vi.fn(),
};

const mockThreatRepo = {
  getThreat: vi.fn(),
};

describe('AccountsController', () => {
  let controller: AccountsController;

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new AccountsController(mockRepo as any, mockThreatRepo as any);
  });

  it('findAll delegates to repo.findAll with parsed params', async () => {
    const response = { data: [{ account_id: 'a1' }], meta: { total: 1, page: 1, limit: 25 } };
    mockRepo.findAll.mockResolvedValue(response);

    const result = await controller.findAll(
      1,
      25,
      'bot_score',
      'desc',
      '0.5',
      undefined,
      undefined
    );

    expect(mockRepo.findAll).toHaveBeenCalledWith({
      page: 1,
      limit: 25,
      sort: 'bot_score',
      order: 'desc',
      min_score: 0.5,
    });
    expect(result).toEqual(response);
  });

  it('findAll passes undefined min_score when not provided', async () => {
    const response = { data: [], meta: { total: 0, page: 1, limit: 25 } };
    mockRepo.findAll.mockResolvedValue(response);

    await controller.findAll(1, 25, undefined, undefined, undefined, undefined, undefined);

    expect(mockRepo.findAll).toHaveBeenCalledWith({
      page: 1,
      limit: 25,
      sort: undefined,
      order: undefined,
    });
  });

  it('findAll passes platform and min_coordination_score to repo', async () => {
    const response = { data: [], meta: { total: 0, page: 1, limit: 25 } };
    mockRepo.findAll.mockResolvedValue(response);

    const result = await controller.findAll(
      1,
      25,
      'automation_score',
      'desc',
      '0.5',
      '0.3',
      'x_twitter'
    );

    expect(mockRepo.findAll).toHaveBeenCalledWith({
      page: 1,
      limit: 25,
      sort: 'automation_score',
      order: 'desc',
      min_score: 0.5,
      min_coordination_score: 0.3,
      platform: 'x_twitter',
    });
    expect(result).toEqual(response);
  });

  it('findById returns account when found', async () => {
    const account = { account_id: 'a1', platform_author_id: 'user1' };
    mockRepo.findById.mockResolvedValue(account);

    const result = await controller.findById('user1');

    expect(mockRepo.findById).toHaveBeenCalledWith('user1');
    expect(result).toEqual(account);
  });

  it('findById throws NotFoundException when not found', async () => {
    mockRepo.findById.mockResolvedValue(null);

    await expect(controller.findById('nonexistent')).rejects.toThrow(NotFoundException);
  });

  it('getObservations delegates to repo', async () => {
    const response = { data: [{ observation_id: 'o1' }], meta: { total: 1, page: 1, limit: 25 } };
    mockRepo.getObservations.mockResolvedValue(response);

    const result = await controller.getObservations('user1', 1, 25);

    expect(mockRepo.getObservations).toHaveBeenCalledWith('user1', { page: 1, limit: 25 });
    expect(result).toEqual(response);
  });

  it('getEdges delegates to repo', async () => {
    const edgeList = [{ edge_id: 'e1', source_author_id: 'user1', target_author_id: 'user2' }];
    mockRepo.getEdges.mockResolvedValue(edgeList);

    const result = await controller.getEdges('user1');

    expect(mockRepo.getEdges).toHaveBeenCalledWith('user1');
    expect(result).toEqual(edgeList);
  });

  it('getScoreHistory delegates to repo', async () => {
    const history = [{ automation_score: 0.8, coordination_score: 0.3, computed_at: '2026-05-18' }];
    mockRepo.getScoreHistory.mockResolvedValue(history);

    const result = await controller.getScoreHistory('user1');

    expect(mockRepo.getScoreHistory).toHaveBeenCalledWith('user1');
    expect(result).toEqual(history);
  });
});
