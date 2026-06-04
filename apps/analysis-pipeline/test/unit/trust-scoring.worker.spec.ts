import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TrustScoringWorker } from '../../src/trust-scoring/trust-scoring.worker';
import { FLTrustService, FeatureVector } from '../../src/trust-scoring/fltrust.service';
import { FLDetectorService } from '../../src/trust-scoring/fldetector.service';
import { ObservationPayload } from '../../src/common/observation-payload.interface';

const mockRabbitmq = {
  createConsumerChannel: vi.fn(),
  publishToExchange: vi.fn(),
} as any;

// Minimal mock of the repository
const mockGetCollector = vi.fn();
const mockGetCentroid = vi.fn();
const mockGetHistory = vi.fn();
const mockGetCrossValidationData = vi.fn();
const mockUpdateCollector = vi.fn();
const mockQuarantineCollector = vi.fn();

const mockRepo = {
  getCollector: mockGetCollector,
  getCentroid: mockGetCentroid,
  getHistory: mockGetHistory,
  getCrossValidationData: mockGetCrossValidationData,
  updateCollector: mockUpdateCollector,
  quarantineCollector: mockQuarantineCollector,
} as never;

function makePayload(): ObservationPayload {
  return {
    observation_id: 'obs-1',
    platform: 'x_twitter',
    platform_post_id: 'p1',
    platform_author_id: 'a1',
    collector_id: 'c1',
    collector_trust_score: 0.7,
    tier: 'tier2',
    observed_at: '2026-05-17T10:00:00Z',
    obs_type: 'post',
    text_hash: null,
    text_length: 100,
    text_excerpt: 'hello',
    language: 'en',
    likes: 10,
    reposts: 2,
    replies: 1,
    quotes: 0,
    views: 200,
    hashtags: [],
    urls: [],
    cascade_depth: 0,
    cascade_root_id: null,
    reply_to_id: null,
    media_count: 0,
    has_url: false,
    has_media: false,
    phash: null,
    dhash: null,
    stego_flag: false,
    stego_score: null,
    account_creation_date: null,
    followers: 500,
    following: 100,
    posting_regularity: 0.6,
  };
}

function makeCentroid(): FeatureVector {
  return [0.6, 0.1, 5, 365, 0, 0.02, 0, 1, 0.35, 0, 0, 0];
}

describe('TrustScoringWorker', () => {
  let worker: TrustScoringWorker;

  beforeEach(() => {
    vi.clearAllMocks();
    worker = new TrustScoringWorker(
      mockRepo,
      new FLTrustService(),
      new FLDetectorService(),
      mockRabbitmq
    );
  });

  it('calls updateCollector with a trust score between 0 and 1', async () => {
    mockGetCollector.mockResolvedValue({
      acceptance_rate: 0.7,
      consistency_score: 0.8,
      freshness_score: 0.6,
      unique_observation_ratio: 0.5,
      cross_validation_bonus: 0.3,
      days_since_last_contribution: 1,
      consecutive_anomalies: 0,
      days_below_threshold: 0,
      last_active_at: null,
    });
    mockGetCentroid.mockResolvedValue(makeCentroid());
    mockGetHistory.mockResolvedValue([0.7, 0.75, 0.8, 0.72]);
    mockGetCrossValidationData.mockResolvedValue({
      collectorAvgScore: 0.7,
      globalAvgScore: 0.72,
      overlapCount: 5,
    });
    mockUpdateCollector.mockResolvedValue(undefined);

    await worker.handleTrustScore(makePayload());

    expect(mockUpdateCollector).toHaveBeenCalledOnce();
    const call = mockUpdateCollector.mock.calls[0][0] as {
      trust_score: number;
      freshness_score: number;
      cross_validation_bonus: number;
    };
    expect(call.trust_score).toBeGreaterThanOrEqual(0);
    expect(call.trust_score).toBeLessThanOrEqual(1);
    // freshness should be 1.0 (new observation just arrived)
    expect(call.freshness_score).toBeCloseTo(1.0);
    // cross_validation_bonus should be computed (deviation 0.02 → bonus ~0.98)
    expect(call.cross_validation_bonus).toBeCloseTo(0.98);
  });

  it('calls quarantineCollector when trust_score < 0.05 sustained > 7 days', async () => {
    mockGetCollector.mockResolvedValue({
      acceptance_rate: 0.01,
      consistency_score: 0.01,
      freshness_score: 0.01,
      unique_observation_ratio: 0.01,
      cross_validation_bonus: 0.0,
      days_since_last_contribution: 10,
      consecutive_anomalies: 0,
      days_below_threshold: 8, // > 7 days
      last_active_at: null,
    });
    mockGetCentroid.mockResolvedValue(makeCentroid());
    mockGetHistory.mockResolvedValue([0.8, 0.8, 0.8]); // no anomaly from FLDetector
    mockGetCrossValidationData.mockResolvedValue({
      collectorAvgScore: 0.01,
      globalAvgScore: 0.7,
      overlapCount: 10,
    });
    mockUpdateCollector.mockResolvedValue(undefined);
    mockQuarantineCollector.mockResolvedValue(undefined);

    await worker.handleTrustScore(makePayload());

    expect(mockQuarantineCollector).toHaveBeenCalledWith('c1', expect.any(String));
  });

  it('does NOT quarantine a fresh collector with DB-default acceptance_rate', async () => {
    // Regression: acceptance_rate defaulted to 0 in the schema, which caused
    // immediate quarantine because 0.1 * trustSignal + 0.9 * 0 < 0.02
    // for any trustSignal below 0.2. Schema default is now 0.5.
    mockGetCollector.mockResolvedValue({
      acceptance_rate: 0.5, // schema default (was 0, causing quarantine)
      consistency_score: 0.5,
      freshness_score: 0.5,
      unique_observation_ratio: 0.5,
      cross_validation_bonus: 0,
      days_since_last_contribution: 0,
      consecutive_anomalies: 0,
      days_below_threshold: 0,
      last_active_at: null,
    });
    mockGetCentroid.mockResolvedValue(makeCentroid());
    mockGetHistory.mockResolvedValue([]);
    mockGetCrossValidationData.mockResolvedValue({
      collectorAvgScore: 0.5,
      globalAvgScore: 0.5,
      overlapCount: 0,
    });
    mockUpdateCollector.mockResolvedValue(undefined);

    await worker.handleTrustScore(makePayload());

    expect(mockQuarantineCollector).not.toHaveBeenCalled();
    const call = mockUpdateCollector.mock.calls[0][0] as { acceptance_rate: number };
    expect(call.acceptance_rate).toBeGreaterThan(0.02);
  });

  it('does NOT call quarantineCollector when trust_score is healthy', async () => {
    mockGetCollector.mockResolvedValue({
      acceptance_rate: 0.8,
      consistency_score: 0.8,
      freshness_score: 0.8,
      unique_observation_ratio: 0.8,
      cross_validation_bonus: 0.5,
      days_since_last_contribution: 0,
      consecutive_anomalies: 0,
      days_below_threshold: 0,
      last_active_at: null,
    });
    mockGetCentroid.mockResolvedValue(makeCentroid());
    mockGetHistory.mockResolvedValue([0.8, 0.82, 0.79]);
    mockGetCrossValidationData.mockResolvedValue({
      collectorAvgScore: 0.8,
      globalAvgScore: 0.78,
      overlapCount: 8,
    });
    mockUpdateCollector.mockResolvedValue(undefined);

    await worker.handleTrustScore(makePayload());

    expect(mockQuarantineCollector).not.toHaveBeenCalled();
  });
});
