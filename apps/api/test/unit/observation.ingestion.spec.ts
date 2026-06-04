import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ObservationIngestion } from '../../src/app/modules/observation/ingestion/observation.ingestion';

const VALID_ITEM = {
  platform: 'x_twitter',
  platform_post_id: 'a'.repeat(64),
  platform_author_id: 'b'.repeat(64),
  observed_at: new Date().toISOString(),
  obs_type: 'post',
  dp_epsilon: 1.0,
};
const COLLECTOR = { collector_id: 'col-uuid', trust_score: 0.9 };

function build() {
  const inputChecker = {
    check: vi.fn().mockResolvedValue({ outcome: 'pass', isDuplicate: false, contentHash: 'hash' }),
  };
  const txWriter = {
    runInsideTx: vi.fn().mockResolvedValue({ eventId: 'evt-uuid', observationId: 'obs-uuid' }),
  };
  const dispatcher = { dispatch: vi.fn().mockResolvedValue(undefined) };
  return {
    ingestion: new ObservationIngestion(
      inputChecker as never,
      txWriter as never,
      dispatcher as never
    ),
    inputChecker,
    txWriter,
    dispatcher,
  };
}

describe('ObservationIngestion (slim orchestrator)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('accepts a passing item: returns accepted + observation_id', async () => {
    const { ingestion, inputChecker, txWriter, dispatcher } = build();
    const result = await ingestion.processItem(VALID_ITEM as never, COLLECTOR, 'v1.0', 0);
    expect(result.status).toBe('accepted');
    expect(result.observation_id).toBe('obs-uuid');
    expect(inputChecker.check).toHaveBeenCalledOnce();
    expect(txWriter.runInsideTx).toHaveBeenCalledOnce();
    expect(dispatcher.dispatch).toHaveBeenCalledOnce();
  });

  it('rejects an item without opening a transaction', async () => {
    const { ingestion, inputChecker, txWriter, dispatcher } = build();
    inputChecker.check.mockResolvedValue({
      outcome: 'rejected',
      rejection_code: 'DP_EPSILON_MISSING',
    });
    const result = await ingestion.processItem(VALID_ITEM as never, COLLECTOR, 'v1.0', 0);
    expect(result.status).toBe('rejected');
    expect(result.rejection_code).toBe('DP_EPSILON_MISSING');
    expect(txWriter.runInsideTx).not.toHaveBeenCalled();
    expect(dispatcher.dispatch).not.toHaveBeenCalled();
  });

  it('marks duplicates and still dispatches', async () => {
    const { ingestion, inputChecker, txWriter, dispatcher } = build();
    inputChecker.check.mockResolvedValue({ outcome: 'pass', isDuplicate: true, contentHash: 'h' });
    txWriter.runInsideTx.mockResolvedValue({ eventId: 'evt-uuid', observationId: null });
    const result = await ingestion.processItem(VALID_ITEM as never, COLLECTOR, 'v1.0', 0);
    expect(result.status).toBe('duplicate');
    expect(result.observation_id).toBeNull();
    expect(dispatcher.dispatch).toHaveBeenCalledOnce();
  });
});
