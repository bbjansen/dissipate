import { Injectable, Inject } from '@nestjs/common';
import { eq, desc, ne, isNull, sql } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DRIZZLE_CONNECTION } from '../../../../infrastructure/database/tokens';
import { collectors } from '../../../../infrastructure/database/schema/collectors.schema';
import { trustScoreHistory } from '../../../../infrastructure/database/schema/trust-score-history.schema';
import { featureCentroids } from '../../../../infrastructure/database/schema/feature-centroids.schema';
import { events } from '../../../../infrastructure/database/schema/events.schema';
import type { TrustScoringRepository, CollectorState, CrossValidationData } from './trust-scoring.worker';
import type { FeatureVector } from './fltrust.service';

@Injectable()
export class TrustScoringRepoDrizzle implements TrustScoringRepository {
  constructor(
    @Inject(DRIZZLE_CONNECTION) private readonly db: NodePgDatabase,
  ) {}

  async getCollector(collectorId: string): Promise<CollectorState> {
    const rows = await this.db
      .select({
        acceptance_rate:           collectors.acceptance_rate,
        consistency_score:         collectors.consistency_score,
        freshness_score:           collectors.freshness_score,
        overlap_score:             collectors.overlap_score,
        unique_observations:       collectors.unique_observations,
        total_submissions:         collectors.total_submissions,
        last_active_at:            collectors.last_active_at,
        consecutive_anomalies:     collectors.consecutive_anomalies,
        days_below_threshold:      collectors.days_below_threshold,
      })
      .from(collectors)
      .where(eq(collectors.collector_id, collectorId))
      .limit(1);

    if (rows.length === 0) {
      return {
        acceptance_rate: 0.5,
        consistency_score: 0.5,
        freshness_score: 0.5,
        unique_observation_ratio: 0.5,
        cross_validation_bonus: 0.5,
        days_since_last_contribution: 0,
        consecutive_anomalies: 0,
        days_below_threshold: 0,
        last_active_at: null,
      };
    }

    const row = rows[0];
    const totalSubmissions = row.total_submissions ?? 0;
    const uniqueObservations = row.unique_observations ?? 0;
    const uniqueObservationRatio = totalSubmissions > 0
      ? uniqueObservations / totalSubmissions
      : 0.5;

    const lastActiveAt = row.last_active_at ? new Date(row.last_active_at) : null;
    const daysSinceLastContribution = lastActiveAt
      ? Math.floor((Date.now() - lastActiveAt.getTime()) / 86_400_000)
      : 0;

    return {
      acceptance_rate:           row.acceptance_rate ?? 0.5,
      consistency_score:         row.consistency_score ?? 0.5,
      freshness_score:           row.freshness_score ?? 0.5,
      unique_observation_ratio:  uniqueObservationRatio,
      cross_validation_bonus:    row.overlap_score ?? 0.5,
      days_since_last_contribution: daysSinceLastContribution,
      consecutive_anomalies:     row.consecutive_anomalies ?? 0,
      days_below_threshold:      row.days_below_threshold ?? 0,
      last_active_at:            lastActiveAt,
    };
  }

  async getCentroid(narrativeCluster: string | null): Promise<FeatureVector> {
    const condition = narrativeCluster === null
      ? isNull(featureCentroids.narrative_cluster)
      : eq(featureCentroids.narrative_cluster, narrativeCluster);

    const rows = await this.db
      .select({ feature_vector: featureCentroids.feature_vector })
      .from(featureCentroids)
      .where(condition)
      .limit(1);

    if (rows.length === 0) {
      return [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    }

    return rows[0].feature_vector as FeatureVector;
  }

  async getHistory(collectorId: string): Promise<number[]> {
    const rows = await this.db
      .select({ trust_signal: trustScoreHistory.trust_signal })
      .from(trustScoreHistory)
      .where(eq(trustScoreHistory.collector_id, collectorId))
      .orderBy(desc(trustScoreHistory.computed_at))
      .limit(30);

    return rows.map((r) => r.trust_signal);
  }

  /**
   * Cross-validation proxy: compares the collector's average trust signals
   * against the global mean for posts that this collector shares with others.
   *
   * Uses events_log to find overlapping platform_post_ids between this
   * collector and all other collectors, then compares average trust signals
   * from trust_score_history.
   */
  async getCrossValidationData(collectorId: string): Promise<CrossValidationData> {
    // Find platform_post_ids this collector has submitted
    const collectorPosts = this.db
      .select({ platform_post_id: events.platform_post_id })
      .from(events)
      .where(eq(events.collector_id, collectorId))
      .as('collector_posts');

    // Find other collectors who submitted the same posts
    const overlapping = await this.db
      .select({
        overlapCount: sql<number>`count(distinct ${events.platform_post_id})`.as('overlap_count'),
        globalAvg: sql<number>`coalesce(avg(${trustScoreHistory.trust_signal}), 0.5)`.as('global_avg'),
      })
      .from(events)
      .innerJoin(collectorPosts, eq(events.platform_post_id, collectorPosts.platform_post_id))
      .innerJoin(trustScoreHistory, eq(events.collector_id, trustScoreHistory.collector_id))
      .where(ne(events.collector_id, collectorId))
      .limit(1);

    const collectorAvgRows = await this.db
      .select({
        avg: sql<number>`coalesce(avg(${trustScoreHistory.trust_signal}), 0.5)`.as('collector_avg'),
      })
      .from(trustScoreHistory)
      .where(eq(trustScoreHistory.collector_id, collectorId))
      .limit(1);

    const overlapCount = overlapping[0]?.overlapCount ?? 0;
    const globalAvgScore = overlapping[0]?.globalAvg ?? 0.5;
    const collectorAvgScore = collectorAvgRows[0]?.avg ?? 0.5;

    return { collectorAvgScore, globalAvgScore, overlapCount };
  }

  async updateCollector(update: {
    collector_id: string;
    trust_score: number;
    trust_signal: number;
    acceptance_rate: number;
    consistency_score: number;
    freshness_score: number;
    cross_validation_bonus: number;
    consecutive_anomalies: number;
  }): Promise<void> {
    await this.db
      .update(collectors)
      .set({
        trust_score:           update.trust_score,
        acceptance_rate:       update.acceptance_rate,
        consistency_score:     update.consistency_score,
        freshness_score:       update.freshness_score,
        overlap_score:         update.cross_validation_bonus,
        consecutive_anomalies: update.consecutive_anomalies,
        last_active_at:        sql`now()`,
        trust_updated_at:      sql`now()`,
        updated_at:            sql`now()`,
      })
      .where(eq(collectors.collector_id, update.collector_id));

    await this.db.insert(trustScoreHistory).values({
      collector_id:  update.collector_id,
      trust_signal:  update.trust_signal,
    });
  }

  async quarantineCollector(collectorId: string, reason: string): Promise<void> {
    await this.db
      .update(collectors)
      .set({
        active:          false,
        deleted_at:      sql`now()`,
        deletion_reason: reason,
        updated_at:      sql`now()`,
      })
      .where(eq(collectors.collector_id, collectorId));
  }
}
