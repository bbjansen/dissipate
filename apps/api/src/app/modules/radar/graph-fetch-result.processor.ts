import { Injectable, Logger } from '@nestjs/common';
import { RabbitmqPublisher } from '@dissipate/common/rabbitmq/rabbitmq.publisher';
import { GraphQueryReadModel } from './graph-query.read-model.js';
import { GraphRepository } from './graph.repository.js';

export interface FlaggedAccount {
  target_author_id: string;
  screen_name: string | null;
  automation_score: number | null;
  coordination_score: number | null;
}

export interface ProcessedScanResult {
  followers: number;
  following: number;
  flagged: number;
  inserted: number;
}

export interface GraphFetchEntry {
  target_author_id: string;
  target_screen_name: string;
  target_followers?: number;
  target_following?: number;
  target_created_at?: Date;
  relationship: 'follows' | 'followed_by';
  source: string;
}

/**
 * Persists fetched graph relationships, cross-references against the
 * accounts table for flagged accounts, and publishes the top-N threat
 * alerts. Replaces the inline upsert + alert-publish blocks that used
 * to live on {@link GraphScanner.scanUserInternal}.
 */
@Injectable()
export class GraphFetchResultProcessor {
  private readonly logger = new Logger(GraphFetchResultProcessor.name);

  constructor(
    private readonly graphRepo: GraphRepository,
    private readonly graphQueries: GraphQueryReadModel,
    private readonly rmq: RabbitmqPublisher
  ) {}

  async persistAndAlert(userId: string, entries: GraphFetchEntry[]): Promise<ProcessedScanResult> {
    const inserted = await this.graphRepo.upsertRelationships(userId, 'x_twitter', entries);
    const flagged = await this.graphQueries.getFlaggedAccounts(userId);
    if (flagged.length > 0) {
      await this.publishFlaggedAlerts(userId, flagged);
    }
    const followers = entries.filter((e) => e.relationship === 'followed_by').length;
    const following = entries.filter((e) => e.relationship === 'follows').length;
    return { followers, following, flagged: flagged.length, inserted };
  }

  private async publishFlaggedAlerts(userId: string, flagged: FlaggedAccount[]): Promise<void> {
    const alertsToPublish = flagged.slice(0, 10);
    for (const f of alertsToPublish) {
      const autoScore = f.automation_score ?? 0;
      const coordScore = f.coordination_score ?? 0;
      const maxScore = Math.max(autoScore, coordScore);
      const severity = maxScore >= 0.95 ? 'critical' : maxScore >= 0.8 ? 'high' : 'medium';

      await this.rmq.publishToExchange('alerts.trigger', `alert.score.${severity}`, {
        alert_type: 'score_update',
        entity_type: 'account',
        entity_id: f.target_author_id,
        severity,
        title: 'Threat detected in your network',
        body: `${f.screen_name ?? f.target_author_id.slice(0, 12)} — automation: ${(autoScore * 100).toFixed(0)}%, coordination: ${(coordScore * 100).toFixed(0)}%`,
        scores: {
          automation_score: autoScore,
          coordination_score: coordScore,
        },
      });
    }
    this.logger.log(`Published ${alertsToPublish.length} threat alerts for user ${userId}`);
  }
}
