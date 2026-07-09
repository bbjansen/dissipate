import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { AlertsController } from '../../../src/app/modules/alerts/alerts.controller';

const mockRepo = {
  findAll: vi.fn(),
  acknowledge: vi.fn(),
  dismiss: vi.fn(),
};

const mockReq = (sub: string) => ({ user: { sub } });

describe('AlertsController', () => {
  let controller: AlertsController;

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new AlertsController(mockRepo as any);
  });

  it('findAll delegates to repo.findAll with params', async () => {
    const response = {
      data: [{ alert_id: 'a1', type: 'coordination', severity: 'high' }],
      meta: { total: 1, page: 1, limit: 25 },
    };
    mockRepo.findAll.mockResolvedValue(response);

    const result = await controller.findAll({
      page: 1,
      limit: 25,
      severity: 'high',
      type: 'coordination',
    });

    expect(mockRepo.findAll).toHaveBeenCalledWith({
      page: 1,
      limit: 25,
      severity: 'high',
      type: 'coordination',
    });
    expect(result).toEqual(response);
  });

  it('findAll works without optional filters', async () => {
    const response = { data: [], meta: { total: 0, page: 1, limit: 25 } };
    mockRepo.findAll.mockResolvedValue(response);

    const result = await controller.findAll({ page: 1, limit: 25 });

    expect(mockRepo.findAll).toHaveBeenCalledWith({
      page: 1,
      limit: 25,
    });
    expect(result).toEqual(response);
  });

  it('findAll passes since param to repo', async () => {
    const response = { data: [], meta: { total: 0, page: 1, limit: 25 } };
    mockRepo.findAll.mockResolvedValue(response);

    const since = '2026-05-17T00:00:00.000Z';
    const result = await controller.findAll({ page: 1, limit: 25, since });

    expect(mockRepo.findAll).toHaveBeenCalledWith({
      page: 1,
      limit: 25,
      since,
    });
    expect(result).toEqual(response);
  });

  it('acknowledge delegates to repo and returns result', async () => {
    const alert = {
      alert_id: 'a1',
      acknowledged_at: '2026-05-18T10:00:00Z',
      acknowledged_by: 'u1',
    };
    mockRepo.acknowledge.mockResolvedValue(alert);

    const result = await controller.acknowledge('a1', mockReq('u1'));

    expect(mockRepo.acknowledge).toHaveBeenCalledWith('a1', 'u1');
    expect(result).toEqual(alert);
  });

  it('acknowledge throws NotFoundException when alert not found', async () => {
    mockRepo.acknowledge.mockResolvedValue(null);

    await expect(controller.acknowledge('nonexistent', mockReq('u1'))).rejects.toThrow(
      NotFoundException
    );
  });

  it('dismiss delegates to repo and returns result', async () => {
    const alert = { alert_id: 'a1', dismissed_at: '2026-05-18T10:00:00Z', dismissed_by: 'u1' };
    mockRepo.dismiss.mockResolvedValue(alert);

    const result = await controller.dismiss('a1', mockReq('u1'));

    expect(mockRepo.dismiss).toHaveBeenCalledWith('a1', 'u1');
    expect(result).toEqual(alert);
  });

  it('dismiss throws NotFoundException when alert not found', async () => {
    mockRepo.dismiss.mockResolvedValue(null);

    await expect(controller.dismiss('nonexistent', mockReq('u1'))).rejects.toThrow(
      NotFoundException
    );
  });
});
