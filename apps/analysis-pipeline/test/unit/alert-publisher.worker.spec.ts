import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AlertPublisherWorker } from '../../src/alert-publisher/alert-publisher.worker';
import { ScorePushbackDto } from '../../src/common/score-pushback.dto';

const mockRabbitmq = {
  createConsumerChannel: vi.fn(),
  publishToExchange: vi.fn(),
} as any;

const mockGetRoom = vi.fn();
const mockPersistAlert = vi.fn().mockResolvedValue(undefined);
const mockEmitToRoom = vi.fn();

const mockRepo = {
  getSocketRoomForCollector: mockGetRoom,
  persistAlert: mockPersistAlert,
} as never;

const mockGateway = {
  emitToRoom: mockEmitToRoom,
} as never;

function makeDto(overrides: Partial<ScorePushbackDto> = {}): ScorePushbackDto {
  return {
    type: 'score_update',
    entity_type: 'account',
    entity_id: 'account-abc',
    scores: { automation: 0.9, coordination: 0.7 },
    timestamp: '2026-05-17T10:00:00Z',
    ...overrides,
  };
}

describe('AlertPublisherWorker', () => {
  let worker: AlertPublisherWorker;

  beforeEach(() => {
    vi.clearAllMocks();
    worker = new AlertPublisherWorker(mockRepo, mockGateway, mockRabbitmq);
  });

  it('emits the DTO to the correct socket.io room', async () => {
    mockGetRoom.mockResolvedValue('room:collector-xyz');
    mockEmitToRoom.mockResolvedValue(undefined);

    const dto = makeDto({ entity_id: 'collector-xyz' });
    await worker.handleAlertPush(dto);

    expect(mockGetRoom).toHaveBeenCalledWith('collector-xyz');
    expect(mockEmitToRoom).toHaveBeenCalledWith('room:collector-xyz', dto);
  });

  it('persists the alert to the database before emitting to WebSocket', async () => {
    mockGetRoom.mockResolvedValue('room:collector-xyz');
    mockEmitToRoom.mockResolvedValue(undefined);

    const callOrder: string[] = [];
    mockPersistAlert.mockImplementation(async () => {
      callOrder.push('persistAlert');
    });
    mockEmitToRoom.mockImplementation(async () => {
      callOrder.push('emitToRoom');
    });

    const dto = makeDto({
      entity_id: 'collector-xyz',
      scores: { automation: 0.9, coordination: 0.7 },
    });
    await worker.handleAlertPush(dto);

    expect(mockPersistAlert).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'score_threshold',
        severity: 'high',
        title: expect.stringContaining('collector-xyz'),
      })
    );
    expect(callOrder).toEqual(['persistAlert', 'emitToRoom']);
  });

  it('logs a warning and does not throw when no room is found for the entity', async () => {
    mockGetRoom.mockResolvedValue(null);

    // Should not throw — missing rooms are a normal operational state
    // (collector may have disconnected)
    await expect(worker.handleAlertPush(makeDto())).resolves.toBeUndefined();
    expect(mockEmitToRoom).not.toHaveBeenCalled();
  });
});
