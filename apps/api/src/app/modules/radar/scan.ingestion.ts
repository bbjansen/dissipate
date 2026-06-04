import { Injectable, Inject } from '@nestjs/common';
import { GraphQueryReadModel } from './graph-query.read-model';
import { GraphRepository } from './graph.repository';
import { ScanDispatcher } from './scan.dispatcher';
import type { ScanResultPayloadDto } from './dto/scan-result.dto';
import { RabbitmqPublisher } from '@dissipate/common/rabbitmq/rabbitmq.publisher';

/**
 * Processes scan results received from external sources (legacy data-collector endpoint).
 *
 * The primary graph scan flow now runs through GraphScanner, which fetches, upserts,
 * cross-references, and alerts all internally using user X OAuth tokens.
 *
 * This service is retained for backward compatibility with the POST /v1/radar/scan/results
 * endpoint, allowing any external system to push results if needed.
 */
@Injectable()
export class ScanIngestion {
  // eslint-disable-next-line max-params -- 4th dep is the read-model split sibling of GraphRepository (R1); facade-style usage, exempt per spec §3.6.
  constructor(
    private readonly graphRepo: GraphRepository,
    private readonly graphQueries: GraphQueryReadModel,
    private readonly dispatcher: ScanDispatcher,
    @Inject(RabbitmqPublisher) private readonly rmq: RabbitmqPublisher
  ) {}

  /**
   * Process scan results received from an external source.
   * - Updates scan state to in_progress
   * - Upserts all relationships into user_graph
   * - Cross-references against accounts table for flagged accounts
   * - Updates scan state to complete with counts
   */
  async ingest(payload: ScanResultPayloadDto): Promise<{
    inserted: number;
    flagged: number;
  }> {
    const { user_id, platform, accounts } = payload;

    // Update state to in_progress
    await this.dispatcher.updateScanState(user_id, 'in_progress');

    try {
      // Map accounts to repository format
      const entries = accounts.map((a) => ({
        target_author_id: a.rest_id,
        target_screen_name: a.screen_name,
        target_followers: a.followers_count,
        target_following: a.friends_count,
        target_created_at: new Date(a.created_at),
        relationship: a.relationship as 'follows' | 'followed_by',
        source: 'graph_sync' as const,
      }));

      // Upsert all relationships
      const inserted = await this.graphRepo.upsertRelationships(
        user_id,
        platform as 'x_twitter',
        entries
      );

      // Cross-reference for flagged accounts
      const flagged = await this.graphQueries.getFlaggedAccounts(user_id);

      // Update state to complete
      await this.dispatcher.updateScanState(user_id, 'complete', inserted, flagged.length);

      console.log(
        `[scan-ingestion] Ingested ${inserted} relationships for user ${user_id}, ${flagged.length} flagged`
      );

      // Publish alerts for flagged accounts so Shield/Push workers notify the user
      if (flagged.length > 0) {
        for (const f of flagged.slice(0, 10)) {
          const autoScore = f.automation_score ?? 0;
          const coordScore = f.coordination_score ?? 0;
          const maxScore = Math.max(autoScore, coordScore);
          const severity = maxScore >= 0.95 ? 'critical' : maxScore >= 0.8 ? 'high' : 'medium';

          await this.rmq.publishToExchange('alerts.trigger', `alert.score.${severity}`, {
            alert_type: 'score_update',
            entity_type: 'account',
            entity_id: f.target_author_id,
            severity,
            title: `Threat detected in your network`,
            body: `${f.screen_name ?? f.target_author_id.slice(0, 12)} — automation: ${(autoScore * 100).toFixed(0)}%, coordination: ${(coordScore * 100).toFixed(0)}%`,
            scores: { automation_score: autoScore, coordination_score: coordScore },
          });
        }

        console.log(
          `[scan-ingestion] Published ${Math.min(flagged.length, 10)} threat alerts for user ${user_id}`
        );
      }

      return { inserted, flagged: flagged.length };
    } catch (err) {
      await this.dispatcher.updateScanState(user_id, 'failed');
      throw err;
    }
  }
}
