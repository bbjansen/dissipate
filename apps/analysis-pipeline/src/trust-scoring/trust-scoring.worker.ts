import { Injectable, Logger, OnModuleInit, OnModuleDestroy, Inject } from '@nestjs/common';
import type * as amqp from 'amqplib';
import { RabbitmqService } from '../../../../libs/common/rabbitmq/rabbitmq.service';
import { BaseWorker } from '../common/base.worker';
import { ObservationPayload } from '../common/observation-payload.interface';
import { QUEUE_NAMES } from '../topology/topology.module';
import { FLTrustService, FeatureVector, TrustComponents } from './fltrust.service';
import { FLDetectorService } from './fldetector.service';
import { TRUST_SCORING_REPO } from './trust-scoring-repo.token';

export interface CollectorState extends TrustComponents {
  consecutive_anomalies: number;
  days_below_threshold: number;
  last_active_at: Date | null;
}

export interface CrossValidationData {
  collectorAvgScore: number;
  globalAvgScore: number;
  overlapCount: number;
}

export interface TrustScoringRepository {
  getCollector(collectorId: string): Promise<CollectorState>;
  getCentroid(narrativeCluster: string | null): Promise<FeatureVector>;
  getHistory(collectorId: string): Promise<number[]>;
  getCrossValidationData(collectorId: string): Promise<CrossValidationData>;
  updateCollector(update: {
    collector_id: string;
    trust_score: number;
    trust_signal: number;
    acceptance_rate: number;
    consistency_score: number;
    freshness_score: number;
    cross_validation_bonus: number;
    consecutive_anomalies: number;
  }): Promise<void>;
  quarantineCollector(collectorId: string, reason: string): Promise<void>;
}

@Injectable()
export class TrustScoringWorker extends BaseWorker implements OnModuleInit, OnModuleDestroy {
  readonly queueName = QUEUE_NAMES.TRUST_SCORE;
  private readonly logger = new Logger(TrustScoringWorker.name);
  private channel: amqp.Channel | null = null;

  constructor(
    @Inject(TRUST_SCORING_REPO) private readonly repo: TrustScoringRepository,
    private readonly flTrust: FLTrustService,
    private readonly flDetector: FLDetectorService,
    private readonly rabbitmq: RabbitmqService,
  ) {
    super();
  }

  async onModuleInit(): Promise<void> {
    this.channel = await this.rabbitmq.createConsumerChannel();
    await this.channel.prefetch(20);
    await this.channel.consume(this.queueName, async (msg) => {
      if (!msg) return;
      try {
        const payload: ObservationPayload = JSON.parse(msg.content.toString()) as ObservationPayload;
        await this.handleTrustScore(payload);
        this.channel!.ack(msg);
      } catch (err) {
        this.logger.error(`TrustScoringWorker error: ${(err as Error).message}`);
        this.channel!.nack(msg, false, !msg.fields.redelivered);
      }
    });
    this.logger.log('TrustScoringWorker consuming from ' + this.queueName);
  }

  async onModuleDestroy(): Promise<void> {
    await this.channel?.close();
    this.channel = null;
  }

  async handleTrustScore(payload: ObservationPayload): Promise<void> {
    const state = await this.repo.getCollector(payload.collector_id);

    const accountAgeDays = payload.account_creation_date
      ? Math.floor((Date.now() - new Date(payload.account_creation_date).getTime()) / 86_400_000)
      : 0;

    const v = this.flTrust.buildFeatureVector({
      posting_regularity: payload.posting_regularity ?? 0,
      burst_score:        0,
      followers:          payload.followers,
      following:          payload.following,
      account_age_days:   accountAgeDays,
      cascade_depth:      payload.cascade_depth,
      likes:              payload.likes,
      reposts:            payload.reposts,
      url_count:          payload.urls.length,
      hashtag_count:      payload.hashtags.length,
      text_length:        payload.text_length ?? 0,
      has_media:          payload.has_media,
      stego_flag:         payload.stego_flag,
      cc_sentiment:       null,
    });

    const centroid = await this.repo.getCentroid(null);
    const trustSignal = this.flTrust.computeTrustSignal(v, centroid);
    const newAcceptanceRate = this.flTrust.updateAcceptanceRate(state.acceptance_rate, trustSignal);
    const history = await this.repo.getHistory(payload.collector_id);
    const isAnomaly = this.flDetector.isAnomaly(trustSignal, history);
    const newConsecutiveAnomalies = isAnomaly ? state.consecutive_anomalies + 1 : 0;
    let newConsistencyScore = state.consistency_score;

    if (this.flDetector.shouldDecrementConsistency(newConsecutiveAnomalies)) {
      newConsistencyScore = this.flDetector.decrementConsistencyScore(newConsistencyScore);
    }

    // Recompute freshness: new observation resets to 1.0 (days_since = 0)
    const newFreshness = this.flTrust.computeFreshness(0);

    // Cross-validation bonus: compare collector's scores against global mean
    const cvData = await this.repo.getCrossValidationData(payload.collector_id);
    const newCrossValidationBonus = this.flTrust.computeCrossValidationBonus(
      cvData.collectorAvgScore,
      cvData.globalAvgScore,
      cvData.overlapCount,
    );

    // Current submission resets days_since_last_contribution to 0
    const newTrustScore = this.flTrust.computeTrustScore({
      acceptance_rate:           newAcceptanceRate,
      consistency_score:         newConsistencyScore,
      freshness_score:           newFreshness,
      unique_observation_ratio:  state.unique_observation_ratio,
      cross_validation_bonus:    newCrossValidationBonus,
      days_since_last_contribution: 0,
    });

    await this.repo.updateCollector({
      collector_id:          payload.collector_id,
      trust_score:           newTrustScore,
      trust_signal:          trustSignal,
      acceptance_rate:       newAcceptanceRate,
      consistency_score:     newConsistencyScore,
      freshness_score:       newFreshness,
      cross_validation_bonus: newCrossValidationBonus,
      consecutive_anomalies: newConsecutiveAnomalies,
    });

    if (
      this.flDetector.shouldQuarantine({
        trust_score:           newTrustScore,
        days_below_threshold:  state.days_below_threshold,
        consecutive_anomalies: newConsecutiveAnomalies,
        acceptance_rate:       newAcceptanceRate,
      })
    ) {
      const reason =
        newTrustScore < 0.05
          ? `trust_score ${newTrustScore.toFixed(3)} below 0.05 for ${state.days_below_threshold} days`
          : `acceptance_rate ${newAcceptanceRate.toFixed(3)} below 0.02 or ${newConsecutiveAnomalies} consecutive anomalies`;
      await this.repo.quarantineCollector(payload.collector_id, reason);
    }
  }
}
