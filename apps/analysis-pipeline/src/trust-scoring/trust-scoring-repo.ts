import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { TrustScoringRepository, CollectorState, CrossValidationData } from './trust-scoring.worker';
import type { FeatureVector } from './fltrust.service';

@Injectable()
export class TrustScoringRepo implements TrustScoringRepository {
  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  async getCollector(collectorId: string): Promise<CollectorState> {
    const rows: Array<{
      acceptance_rate: number | null;
      consistency_score: number | null;
      freshness_score: number | null;
      overlap_score: number | null;
      unique_observations: number | null;
      total_submissions: number | null;
      last_active_at: Date | string | null;
      consecutive_anomalies: number | null;
      days_below_threshold: number | null;
    }> = await this.ds.query(
      `SELECT acceptance_rate, consistency_score, freshness_score, overlap_score,
              unique_observations, total_submissions, last_active_at,
              consecutive_anomalies, days_below_threshold
       FROM collectors
       WHERE collector_id = $1
       LIMIT 1`,
      [collectorId],
    );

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

    const row = rows[0]!;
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
    const rows: Array<{ feature_vector: number[] }> = narrativeCluster === null
      ? await this.ds.query(
          `SELECT feature_vector FROM feature_centroids
           WHERE narrative_cluster IS NULL
           LIMIT 1`,
        )
      : await this.ds.query(
          `SELECT feature_vector FROM feature_centroids
           WHERE narrative_cluster = $1
           LIMIT 1`,
          [narrativeCluster],
        );

    if (rows.length === 0) {
      return [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    }

    return rows[0]!.feature_vector as FeatureVector;
  }

  async getHistory(collectorId: string): Promise<number[]> {
    const rows: Array<{ trust_signal: number }> = await this.ds.query(
      `SELECT trust_signal FROM trust_score_history
       WHERE collector_id = $1
       ORDER BY computed_at DESC
       LIMIT 30`,
      [collectorId],
    );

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
    const overlapping: Array<{ overlap_count: number; global_avg: number }> = await this.ds.query(
      `WITH collector_posts AS (
         SELECT platform_post_id FROM events_log
         WHERE collector_id = $1
       )
       SELECT
         count(distinct events_log.platform_post_id)::int AS overlap_count,
         coalesce(avg(trust_score_history.trust_signal), 0.5)::float AS global_avg
       FROM events_log
       INNER JOIN collector_posts
         ON events_log.platform_post_id = collector_posts.platform_post_id
       INNER JOIN trust_score_history
         ON events_log.collector_id = trust_score_history.collector_id
       WHERE events_log.collector_id <> $1
       LIMIT 1`,
      [collectorId],
    );

    const collectorAvgRows: Array<{ collector_avg: number }> = await this.ds.query(
      `SELECT coalesce(avg(trust_signal), 0.5)::float AS collector_avg
       FROM trust_score_history
       WHERE collector_id = $1
       LIMIT 1`,
      [collectorId],
    );

    const overlapCount = overlapping[0]?.overlap_count ?? 0;
    const globalAvgScore = overlapping[0]?.global_avg ?? 0.5;
    const collectorAvgScore = collectorAvgRows[0]?.collector_avg ?? 0.5;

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
    await this.ds.query(
      `UPDATE collectors
       SET trust_score = $2,
           acceptance_rate = $3,
           consistency_score = $4,
           freshness_score = $5,
           overlap_score = $6,
           consecutive_anomalies = $7,
           last_active_at = now(),
           trust_updated_at = now(),
           updated_at = now()
       WHERE collector_id = $1`,
      [
        update.collector_id,
        update.trust_score,
        update.acceptance_rate,
        update.consistency_score,
        update.freshness_score,
        update.cross_validation_bonus,
        update.consecutive_anomalies,
      ],
    );

    await this.ds.query(
      `INSERT INTO trust_score_history (collector_id, trust_signal)
       VALUES ($1, $2)`,
      [update.collector_id, update.trust_signal],
    );
  }

  async quarantineCollector(collectorId: string, reason: string): Promise<void> {
    await this.ds.query(
      `UPDATE collectors
       SET active = false,
           deleted_at = now(),
           deletion_reason = $2,
           updated_at = now()
       WHERE collector_id = $1`,
      [collectorId, reason],
    );
  }
}
