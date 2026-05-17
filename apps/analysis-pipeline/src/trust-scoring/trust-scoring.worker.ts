import { Injectable } from '@nestjs/common';
import { RabbitSubscribe } from '@golevelup/nestjs-rabbitmq';
import { BaseWorker } from '../common/base.worker';
import { ObservationPayload } from '../common/observation-payload.interface';
import { EXCHANGE_NAMES, QUEUE_NAMES } from '../topology/topology.module';
import { FLTrustService, FeatureVector, TrustComponents } from './fltrust.service';
import { FLDetectorService } from './fldetector.service';

export interface CollectorState extends TrustComponents {
  consecutive_anomalies: number;
  days_below_threshold: number;
}

export interface TrustScoringRepository {
  getCollector(collectorId: string): Promise<CollectorState>;
  getCentroid(narrativeCluster: string | null): Promise<FeatureVector>;
  getHistory(collectorId: string): Promise<number[]>;
  updateCollector(update: {
    collector_id: string;
    trust_score: number;
    acceptance_rate: number;
    consistency_score: number;
    consecutive_anomalies: number;
  }): Promise<void>;
  quarantineCollector(collectorId: string, reason: string): Promise<void>;
}

@Injectable()
export class TrustScoringWorker extends BaseWorker {
  readonly queueName = QUEUE_NAMES.TRUST_SCORE;

  constructor(
    private readonly repo: TrustScoringRepository,
    private readonly flTrust: FLTrustService,
    private readonly flDetector: FLDetectorService,
  ) {
    super();
  }

  @RabbitSubscribe({
    exchange: EXCHANGE_NAMES.ANALYSIS_FANOUT,
    routingKey: '',
    queue: QUEUE_NAMES.TRUST_SCORE,
    channel: 'trust-channel',
    queueOptions: {
      durable: true,
      arguments: {
        'x-queue-type': 'quorum',
        'x-dead-letter-exchange': EXCHANGE_NAMES.DLQ_QUARANTINE,
        'x-dead-letter-routing-key': `${QUEUE_NAMES.TRUST_SCORE}.dead`,
        'x-message-ttl': 86400000,
        'x-delivery-limit': 3,
      },
    },
  })
  async handleTrustScore(payload: ObservationPayload): Promise<void> {
    const state = await this.repo.getCollector(payload.collector_id);

    // Build feature vector from observation + account context
    const accountAgeDays = payload.account_creation_date
      ? Math.floor((Date.now() - new Date(payload.account_creation_date).getTime()) / 86400000)
      : 0;

    const v = this.flTrust.buildFeatureVector({
      posting_regularity: payload.posting_regularity ?? 0,
      burst_score: 0,           // TemporalFeatureWorker has not run yet; use 0 as default
      followers: payload.followers,
      following: payload.following,
      account_age_days: accountAgeDays,
      cascade_depth: payload.cascade_depth,
      likes: payload.likes,
      reposts: payload.reposts,
      url_count: payload.urls.length,
      hashtag_count: payload.hashtags.length,
      text_length: payload.text_length ?? 0,
      has_media: payload.has_media,
      stego_flag: payload.stego_flag,
      cc_sentiment: null,       // CognitiveWorker has not run yet
    });

    // Fetch centroid — falls back to global centroid when narrative_category is unknown
    const centroid = await this.repo.getCentroid(null);

    // FLTrust: compute trust signal and update acceptance_rate
    const trustSignal = this.flTrust.computeTrustSignal(v, centroid);
    const newAcceptanceRate = this.flTrust.updateAcceptanceRate(
      state.acceptance_rate,
      trustSignal,
    );

    // FLDetector: check historical consistency
    const history = await this.repo.getHistory(payload.collector_id);
    const isAnomaly = this.flDetector.isAnomaly(trustSignal, history);
    const newConsecutiveAnomalies = isAnomaly
      ? state.consecutive_anomalies + 1
      : 0;

    let newConsistencyScore = state.consistency_score;
    if (this.flDetector.shouldDecrementConsistency(newConsecutiveAnomalies)) {
      newConsistencyScore = this.flDetector.decrementConsistencyScore(newConsistencyScore);
    }

    // Compute new trust score
    const newTrustScore = this.flTrust.computeTrustScore({
      acceptance_rate: newAcceptanceRate,
      consistency_score: newConsistencyScore,
      freshness_score: state.freshness_score,
      unique_observation_ratio: state.unique_observation_ratio,
      cross_validation_bonus: state.cross_validation_bonus,
      days_since_last_contribution: state.days_since_last_contribution,
    });

    await this.repo.updateCollector({
      collector_id: payload.collector_id,
      trust_score: newTrustScore,
      acceptance_rate: newAcceptanceRate,
      consistency_score: newConsistencyScore,
      consecutive_anomalies: newConsecutiveAnomalies,
    });

    // Quarantine check
    if (this.flDetector.shouldQuarantine({
      trust_score: newTrustScore,
      days_below_threshold: state.days_below_threshold,
      consecutive_anomalies: newConsecutiveAnomalies,
      acceptance_rate: newAcceptanceRate,
    })) {
      const reason = newTrustScore < 0.05
        ? `trust_score ${newTrustScore.toFixed(3)} below 0.05 for ${state.days_below_threshold} days`
        : `acceptance_rate ${newAcceptanceRate.toFixed(3)} below 0.02 or ${newConsecutiveAnomalies} consecutive anomalies`;

      await this.repo.quarantineCollector(payload.collector_id, reason);
    }
  }
}
