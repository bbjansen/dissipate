import { Injectable } from '@nestjs/common';

/** 12-dimensional behavioral signal vector — matches spec §4.2 */
export type FeatureVector = [
  number, // posting_regularity
  number, // burst_score
  number, // follower_following_ratio
  number, // account_age_days
  number, // cascade_depth
  number, // engagement_ratio
  number, // url_count
  number, // hashtag_count
  number, // text_length_normalised
  number, // media_present
  number, // has_stego_flag
  number, // cc_sentiment_encoded
];

export interface TrustComponents {
  acceptance_rate: number;
  consistency_score: number;
  freshness_score: number;
  unique_observation_ratio: number;
  cross_validation_bonus: number;
  days_since_last_contribution: number;
}

/** Weights from spec §4.5 / ADR-008. */
const W1 = 0.30; // acceptance_rate
const W2 = 0.22; // consistency_score
const W3 = 0.15; // freshness_score
const W4 = 0.13; // unique_observation_ratio
const W5 = 0.20; // cross_validation_bonus
const DECAY = 0.01;
const ALPHA = 0.1; // EMA smoothing factor

/** Freshness decay constant: 50% decay after ~7 days (ln(2)/7 ≈ 0.099). */
export const FRESHNESS_LAMBDA = 0.1;

@Injectable()
export class FLTrustService {
  /**
   * Cosine similarity between two 12-dimensional vectors.
   * Returns 0.0 if either vector has zero norm (safe division).
   */
  cosineSimilarity(v: FeatureVector, ck: FeatureVector): number {
    let dot = 0;
    let normV = 0;
    let normC = 0;
    for (let i = 0; i < 12; i++) {
      dot   += v[i]  * ck[i];
      normV += v[i]  * v[i];
      normC += ck[i] * ck[i];
    }
    if (normV === 0 || normC === 0) return 0.0;
    return dot / (Math.sqrt(normV) * Math.sqrt(normC));
  }

  /**
   * FLTrust trust signal with ReLU clip.
   * Negative cosine (submission contrary to ground truth) contributes 0.
   * Returns neutral 0.5 when centroid has zero norm (no ground truth data),
   * preventing false quarantines during cold-start.
   */
  computeTrustSignal(v: FeatureVector, ck: FeatureVector): number {
    const centroidNorm = ck.reduce((s, x) => s + x * x, 0);
    const vectorNorm = v.reduce((s, x) => s + x * x, 0);
    if (centroidNorm === 0 || vectorNorm === 0) return 0.5;
    return Math.max(0, this.cosineSimilarity(v, ck));
  }

  /**
   * Exponential moving average update for acceptance_rate.
   * α = 0.1 per spec §4.4.
   */
  updateAcceptanceRate(currentRate: number, trustSignal: number): number {
    return ALPHA * trustSignal + (1 - ALPHA) * currentRate;
  }

  /**
   * Weighted trust score formula, clamped to [0.0, 1.0].
   * See spec §4.5 / ADR-008.
   */
  computeTrustScore(components: TrustComponents): number {
    const raw =
      W1 * components.acceptance_rate
      + W2 * components.consistency_score
      + W3 * components.freshness_score
      + W4 * components.unique_observation_ratio
      + W5 * components.cross_validation_bonus
      - DECAY * components.days_since_last_contribution;

    return Math.min(1.0, Math.max(0.0, raw));
  }

  /**
   * Computes freshness score using exponential decay.
   * Returns exp(-lambda * daysSinceLastContribution).
   * When a new observation arrives (daysSince = 0), freshness is 1.0.
   */
  computeFreshness(daysSinceLastContribution: number): number {
    return Math.exp(-FRESHNESS_LAMBDA * Math.max(0, daysSinceLastContribution));
  }

  /**
   * Cross-validation bonus: how well this collector's observations agree
   * with other collectors who observed the same accounts.
   *
   * Uses a deviation-based proxy: compares the collector's average automation
   * score assignments against the global mean for overlapping accounts.
   * Low deviation yields a high bonus (close to 1.0).
   *
   * @param collectorAvgScore - collector's average score for overlapping accounts
   * @param globalAvgScore    - global average score for the same accounts
   * @param overlapCount      - number of overlapping observations
   * @returns bonus in [0.0, 1.0]; 0.5 when there is no overlap data
   */
  computeCrossValidationBonus(
    collectorAvgScore: number,
    globalAvgScore: number,
    overlapCount: number,
  ): number {
    // Not enough overlap to meaningfully compare — return neutral
    if (overlapCount < 2) return 0.5;

    const deviation = Math.abs(collectorAvgScore - globalAvgScore);
    // deviation 0 → bonus 1.0, deviation 1 → bonus 0.0
    return Math.max(0.0, Math.min(1.0, 1.0 - deviation));
  }

  /**
   * Constructs a 12-dim FeatureVector from an ObservationPayload snapshot
   * plus the account context available at trust-scoring time.
   */
  buildFeatureVector(opts: {
    posting_regularity: number;
    burst_score: number;
    followers: number;
    following: number;
    account_age_days: number;
    cascade_depth: number;
    likes: number;
    reposts: number;
    url_count: number;
    hashtag_count: number;
    text_length: number;
    has_media: boolean;
    stego_flag: boolean;
    cc_sentiment: 'positive' | 'negative' | 'neutral' | 'mixed' | null;
  }): FeatureVector {
    const followerRatio = opts.following > 0
      ? opts.followers / opts.following
      : opts.followers;

    const engagementRatio = opts.followers > 0
      ? (opts.likes + opts.reposts) / opts.followers
      : 0;

    const sentimentMap: Record<string, number> = {
      negative: -1, neutral: 0, positive: 1, mixed: 0.5,
    };
    const sentimentEncoded = opts.cc_sentiment
      ? (sentimentMap[opts.cc_sentiment] ?? 0)
      : 0;

    return [
      opts.posting_regularity,
      opts.burst_score,
      followerRatio,
      opts.account_age_days,
      opts.cascade_depth,
      engagementRatio,
      opts.url_count,
      opts.hashtag_count,
      opts.text_length / 280.0,
      opts.has_media ? 1 : 0,
      opts.stego_flag ? 1 : 0,
      sentimentEncoded,
    ];
  }
}
