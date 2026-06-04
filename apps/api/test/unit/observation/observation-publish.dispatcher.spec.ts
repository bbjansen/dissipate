import { describe, expect, it, vi } from 'vitest';
import { ObservationPublishDispatcher } from '../../../src/app/modules/observation/ingestion/observation-publish.dispatcher';

const ITEM = {
  platform: 'x_twitter',
  platform_post_id: 'p1',
  platform_author_id: 'a1',
  observed_at: new Date().toISOString(),
  obs_type: 'post',
  dp_epsilon: 1,
} as never;

const BASE_INPUT = {
  item: ITEM,
  eventId: 'evt-1',
  observationId: 'obs-1',
  collectorId: 'col-1',
  collectorTrustScore: 0.9,
  extensionVersion: 'v1.0',
  receivedAt: new Date().toISOString(),
  contentHash: 'h',
  isDuplicate: false,
  tier: 3 as const,
};

function build() {
  const publisher = {
    publishToIngestRaw: vi.fn().mockResolvedValue(undefined),
    publishToIngestValid: vi.fn().mockResolvedValue(undefined),
  };
  return {
    dispatcher: new ObservationPublishDispatcher(publisher as never),
    publisher,
  };
}

describe('ObservationPublishDispatcher', () => {
  it('publishes both ingest.raw and ingest.valid for a first-sighting non-duplicate', async () => {
    const { dispatcher, publisher } = build();
    await dispatcher.dispatch(BASE_INPUT);
    expect(publisher.publishToIngestRaw).toHaveBeenCalledOnce();
    expect(publisher.publishToIngestValid).toHaveBeenCalledOnce();
  });

  it('publishes only ingest.raw for a duplicate', async () => {
    const { dispatcher, publisher } = build();
    await dispatcher.dispatch({ ...BASE_INPUT, isDuplicate: true, observationId: null });
    expect(publisher.publishToIngestRaw).toHaveBeenCalledOnce();
    expect(publisher.publishToIngestValid).not.toHaveBeenCalled();
  });

  it('publishes only ingest.raw when observationId is null', async () => {
    const { dispatcher, publisher } = build();
    await dispatcher.dispatch({ ...BASE_INPUT, observationId: null });
    expect(publisher.publishToIngestRaw).toHaveBeenCalledOnce();
    expect(publisher.publishToIngestValid).not.toHaveBeenCalled();
  });

  it('swallows broker errors so the HTTP response is not affected', async () => {
    const { dispatcher, publisher } = build();
    publisher.publishToIngestRaw.mockRejectedValue(new Error('broker down'));
    await expect(dispatcher.dispatch(BASE_INPUT)).resolves.toBeUndefined();
  });
});
