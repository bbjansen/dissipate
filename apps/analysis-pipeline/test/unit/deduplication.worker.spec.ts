import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DeduplicationWorker } from '../../src/deduplication/deduplication.worker';
import { ObservationPayload } from '../../src/common/observation-payload.interface';

const mockUpsert = vi.fn();
const mockInsertEvent = vi.fn();
const mockInsertOutboxEntry = vi.fn();
const mockPublish = vi.fn();

const mockDb = {
  upsertObservation: mockUpsert,
  insertEvent: mockInsertEvent,
  insertOutboxEntry: mockInsertOutboxEntry,
} as never;

const mockRabbitmq = {
  publishToExchange: mockPublish,
  createConsumerChannel: vi.fn(),
} as any;

function makePayload(overrides: Partial<ObservationPayload> = {}): ObservationPayload {
  return {
    observation_id: 'obs-uuid-1',
    platform: 'x_twitter',
    platform_post_id: 'post-123',
    platform_author_id: 'author-456',
    collector_id: 'collector-789',
    collector_trust_score: 0.8,
    tier: 'tier2',
    observed_at: '2026-05-17T10:00:00Z',
    obs_type: 'post',
    text_hash: 'abc123',
    text_length: 120,
    text_excerpt: 'Some post text',
    language: 'en',
    likes: 10, reposts: 5, replies: 2, quotes: 1, views: 500,
    hashtags: ['#news'], urls: [],
    cascade_depth: 0, cascade_root_id: null, reply_to_id: null,
    media_count: 0, has_url: false, has_media: false,
    phash: null, dhash: null,
    stego_flag: false, stego_score: null,
    account_creation_date: null, followers: 1000, following: 200,
    posting_regularity: null,
    ...overrides,
  };
}

describe('DeduplicationWorker', () => {
  let worker: DeduplicationWorker;

  beforeEach(() => {
    vi.clearAllMocks();
    worker = new DeduplicationWorker(mockDb, mockRabbitmq);
  });

  it('publishes ObservationCreatedEvent to analysis.ready when row is newly inserted', async () => {
    mockUpsert.mockResolvedValue({ isNew: true });
    mockInsertEvent.mockResolvedValue(undefined);
    mockInsertOutboxEntry.mockResolvedValue(undefined);
    mockPublish.mockResolvedValue(undefined);

    await worker.handleDedup(makePayload());

    expect(mockPublish).toHaveBeenCalledWith(
      'analysis.ready',
      'x_twitter.tier2',
      expect.objectContaining({
        observation_id:       'obs-uuid-1',
        platform:             'x_twitter',
        platform_post_id:     'post-123',
        platform_author_id:   'author-456',
        like_count:           10,
        repost_count:         5,
        reply_count:          2,
        text_length:          120,
        hashtags:             ['#news'],
        urls:                 [],
        has_media:            false,
        media_urls:           [],
        collector_id:         'collector-789',
        collector_trust_score: 0.8,
        dp_epsilon:           0.5,
      }),
    );
  });

  it('does NOT publish to analysis.ready when the observation already existed', async () => {
    mockUpsert.mockResolvedValue({ isNew: false });
    mockInsertEvent.mockResolvedValue(undefined);

    await worker.handleDedup(makePayload());

    expect(mockPublish).not.toHaveBeenCalled();
  });

  it('writes an event row with deduplicated=false when newly inserted', async () => {
    mockUpsert.mockResolvedValue({ isNew: true });
    mockInsertEvent.mockResolvedValue(undefined);
    mockInsertOutboxEntry.mockResolvedValue(undefined);
    mockPublish.mockResolvedValue(undefined);

    await worker.handleDedup(makePayload());

    expect(mockInsertEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        observation_id: 'obs-uuid-1',
        event_type:     'received',
        deduplicated:   false,
      }),
    );
  });

  it('writes an event row with deduplicated=true when observation already existed', async () => {
    mockUpsert.mockResolvedValue({ isNew: false });
    mockInsertEvent.mockResolvedValue(undefined);

    await worker.handleDedup(makePayload());

    expect(mockInsertEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        observation_id: 'obs-uuid-1',
        event_type:     'received',
        deduplicated:   true,
      }),
    );
  });
});
