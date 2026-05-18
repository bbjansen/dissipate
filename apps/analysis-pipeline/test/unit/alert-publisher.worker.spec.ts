import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AlertPublisherWorker } from '../../src/alert-publisher/alert-publisher.worker';
import { ScorePushbackDto } from '../../src/common/score-pushback.dto';

const mockRabbitmq = {
  createConsumerChannel: vi.fn(),
  publishToExchange: vi.fn(),
} as any;

const mockGetRoom = vi.fn();
const mockEmitToRoom = vi.fn();

const mockRepo = {
  getSocketRoomForCollector: mockGetRoom,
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

  it('logs a warning and does not throw when no room is found for the entity', async () => {
    mockGetRoom.mockResolvedValue(null);

    // Should not throw — missing rooms are a normal operational state
    // (collector may have disconnected)
    await expect(worker.handleAlertPush(makeDto())).resolves.toBeUndefined();
    expect(mockEmitToRoom).not.toHaveBeenCalled();
  });
});
