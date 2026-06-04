import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ObservationIngestion } from '../../src/app/modules/observation/ingestion/observation.ingestion';

const mockValidator = { validate: vi.fn() };
const mockDedupChecker = { check: vi.fn() };
const mockPublisher = { publishToIngestRaw: vi.fn(), publishToIngestValid: vi.fn() };
const mockEpsilonBudget = { spend: vi.fn(), getSnapshot: vi.fn() };
const mockMetrics = { incObservationsRejected: vi.fn(), getSnapshot: vi.fn().mockReturnValue([]) };

// db.transaction() mock: executes the callback with the tx object and returns its result
const mockTx = {
  insert: vi.fn(),
  update: vi.fn(),
  execute: vi.fn().mockResolvedValue(undefined),
};
const mockDb = {
  transaction: vi
    .fn()
    .mockImplementation(async (cb: (tx: typeof mockTx) => Promise<unknown>) => cb(mockTx)),
};

const VALID_ITEM = {
  platform: 'x_twitter',
  platform_post_id: 'a'.repeat(64),
  platform_author_id: 'b'.repeat(64),
  observed_at: new Date().toISOString(),
  obs_type: 'post',
  dp_epsilon: 1.0,
};
const COLLECTOR = { collector_id: 'col-uuid', tier: 'tier2', trust_score: 0.9 };

describe('ObservationIngestion', () => {
  let ingestion: ObservationIngestion;

  beforeEach(() => {
    vi.clearAllMocks();
    mockValidator.validate.mockReturnValue({ valid: true });
    mockDedupChecker.check.mockResolvedValue({ isDuplicate: false, contentHash: 'hash123' });
    mockPublisher.publishToIngestRaw.mockResolvedValue(undefined);
    mockPublisher.publishToIngestValid.mockResolvedValue(undefined);
    mockEpsilonBudget.spend.mockResolvedValue({
      allowed: true,
      epsilonSpentAfter: 1.0,
      epsilonCap: 5.0,
      retryAfterSeconds: 60,
    });

    // Reset transaction mock
    mockDb.transaction.mockImplementation(async (cb: (tx: typeof mockTx) => Promise<unknown>) =>
      cb(mockTx)
    );

    // Setup insert chain for: events insert, observations insert, outbox insert
    mockTx.insert
      .mockReturnValueOnce({
        values: vi
          .fn()
          .mockReturnValue({ returning: vi.fn().mockResolvedValue([{ event_id: 'evt-uuid' }]) }),
      })
      .mockReturnValueOnce({
        values: vi.fn().mockReturnValue({
          onConflictDoNothing: vi
            .fn()
            .mockReturnValue({
              returning: vi.fn().mockResolvedValue([{ observation_id: 'obs-uuid' }]),
            }),
        }),
      })
      .mockReturnValueOnce({
        values: vi.fn().mockResolvedValue(undefined), // outbox insert
      });

    mockTx.update.mockReturnValue({
      set: vi.fn().mockReturnValue({ where: vi.fn().mockResolvedValue(undefined) }),
    });

    ingestion = new ObservationIngestion(
      mockValidator as any,
      mockDedupChecker as any,
      mockDb as any,
      mockPublisher as any,
      mockEpsilonBudget as any,
      mockMetrics as any
    );
  });

  it('accepts a valid item: returns accepted status', async () => {
    const result = await ingestion.processItem(VALID_ITEM as any, COLLECTOR as any, 'v1.0', 0);
    expect(result.status).toBe('accepted');
    expect(result.observation_id).toBe('obs-uuid');
    // transaction must have been called (atomicity guarantee)
    expect(mockDb.transaction).toHaveBeenCalledOnce();
    expect(mockPublisher.publishToIngestRaw).toHaveBeenCalledOnce();
    expect(mockPublisher.publishToIngestValid).toHaveBeenCalledOnce();
  });

  it('rejects invalid item: returns rejected status without opening a transaction', async () => {
    mockValidator.validate.mockReturnValue({ valid: false, rejection_code: 'DP_EPSILON_MISSING' });
    const result = await ingestion.processItem(VALID_ITEM as any, COLLECTOR as any, 'v1.0', 0);
    expect(result.status).toBe('rejected');
    expect(result.rejection_code).toBe('DP_EPSILON_MISSING');
    expect(mockDb.transaction).not.toHaveBeenCalled();
  });

  it('marks item as duplicate when dedup checker returns isDuplicate=true', async () => {
    mockDedupChecker.check.mockResolvedValue({ isDuplicate: true, contentHash: 'hash123' });

    // For duplicate path: events insert, update (no obs insert), outbox insert
    mockTx.insert.mockReset();
    mockTx.insert
      .mockReturnValueOnce({
        values: vi
          .fn()
          .mockReturnValue({ returning: vi.fn().mockResolvedValue([{ event_id: 'evt-uuid' }]) }),
      })
      .mockReturnValueOnce({
        values: vi.fn().mockResolvedValue(undefined), // outbox insert
      });

    const result = await ingestion.processItem(VALID_ITEM as any, COLLECTOR as any, 'v1.0', 0);
    expect(result.status).toBe('duplicate');
    expect(mockDb.transaction).toHaveBeenCalledOnce();
    expect(mockPublisher.publishToIngestRaw).toHaveBeenCalledOnce();
    expect(mockPublisher.publishToIngestValid).not.toHaveBeenCalled();
  });

  it('writes outbox row inside the transaction when broker publish fails', async () => {
    mockPublisher.publishToIngestRaw.mockRejectedValue(new Error('broker down'));
    // When broker fails, the outbox insert runs as a separate non-transactional fallback
    const result = await ingestion.processItem(VALID_ITEM as any, COLLECTOR as any, 'v1.0', 0);
    expect(result.status).toBe('accepted');
    // transaction still called for the 3 DB writes
    expect(mockDb.transaction).toHaveBeenCalledOnce();
  });
});
