import { describe, it, expect, vi, beforeEach } from 'vitest';
import { FedRecoverService } from '../../src/fed-recover/fed-recover.service';

const mockSaveSnapshot = vi.fn();
const mockGetSnapshot = vi.fn();
const mockMarkActive = vi.fn();
const mockPublishRollback = vi.fn();

const mockRepo = {
  saveSnapshot: mockSaveSnapshot,
  getSnapshot: mockGetSnapshot,
  markSnapshotActive: mockMarkActive,
} as never;

const mockAmqp = {
  publish: mockPublishRollback,
} as never;

describe('FedRecoverService', () => {
  let service: FedRecoverService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new FedRecoverService(mockRepo, mockAmqp);
  });

  it('saveSnapshot persists the model snapshot record', async () => {
    mockSaveSnapshot.mockResolvedValue({ snapshot_id: 'snap-1' });

    const result = await service.saveSnapshot({
      model_type: 'bot_scorer',
      checkpoint_at: '2026-05-17T00:00:00Z',
      weights_location: 'dissipate-ml-checkpoints/weights/bot_scorer/v1.2.3/checkpoint.safetensors',
      validation_f1: 0.91,
      is_active: true,
    });

    expect(mockSaveSnapshot).toHaveBeenCalledWith(
      expect.objectContaining({ model_type: 'bot_scorer' })
    );
    expect(result.snapshot_id).toBe('snap-1');
  });

  it('triggerRollback loads the snapshot and publishes a rollback event', async () => {
    mockGetSnapshot.mockResolvedValue({
      snapshot_id: 'snap-prev',
      model_type: 'bot_scorer',
      checkpoint_at: '2026-05-10T00:00:00Z',
      weights_location: 'dissipate-ml-checkpoints/weights/bot_scorer/v1.1.0/checkpoint.safetensors',
    });
    mockMarkActive.mockResolvedValue(undefined);
    mockPublishRollback.mockResolvedValue(undefined);

    await service.triggerRollback('snap-prev');

    expect(mockMarkActive).toHaveBeenCalledWith('snap-prev');
    expect(mockPublishRollback).toHaveBeenCalledWith(
      'model.events',
      'model.rollback.bot_scorer',
      expect.objectContaining({
        snapshot_id: 'snap-prev',
        weights_location:
          'dissipate-ml-checkpoints/weights/bot_scorer/v1.1.0/checkpoint.safetensors',
      })
    );
  });

  it('triggerRollback throws if snapshot not found', async () => {
    mockGetSnapshot.mockResolvedValue(null);

    await expect(service.triggerRollback('nonexistent')).rejects.toThrow(
      'Snapshot nonexistent not found for rollback'
    );
  });
});
