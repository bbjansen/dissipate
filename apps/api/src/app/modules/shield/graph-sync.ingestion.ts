import { Injectable } from '@nestjs/common';
import { GraphRepository } from './graph.repository';
import { GraphSyncDispatcher } from './graph-sync.dispatcher';
import type { GraphSyncResultPayloadDto } from './dto/graph-sync-result.dto';

@Injectable()
export class GraphSyncIngestion {
  constructor(
    private readonly graphRepo: GraphRepository,
    private readonly dispatcher: GraphSyncDispatcher,
  ) {}

  /**
   * Process graph sync results received from the data collector.
   * - Updates sync state to in_progress
   * - Upserts all relationships into user_graph
   * - Cross-references against accounts table for flagged accounts
   * - Updates sync state to complete with counts
   */
  async ingest(payload: GraphSyncResultPayloadDto): Promise<{
    inserted: number;
    flagged: number;
  }> {
    const { user_id, platform, accounts } = payload;

    // Update state to in_progress
    await this.dispatcher.updateSyncState(user_id, 'in_progress');

    try {
      // Map accounts to repository format
      const entries = accounts.map((a) => ({
        target_author_id: a.rest_id,
        target_screen_name: a.screen_name,
        target_followers: String(a.followers_count),
        target_following: String(a.friends_count),
        target_created_at: a.created_at,
        relationship: a.relationship as 'follows' | 'followed_by',
        source: 'graph_sync' as const,
      }));

      // Upsert all relationships
      const inserted = await this.graphRepo.upsertRelationships(
        user_id,
        platform as 'x_twitter',
        entries,
      );

      // Cross-reference for flagged accounts
      const flagged = await this.graphRepo.getFlaggedAccounts(user_id);

      // Update state to complete
      await this.dispatcher.updateSyncState(
        user_id,
        'complete',
        inserted,
        flagged.length,
      );

      console.log(
        `[graph-sync-ingestion] Ingested ${inserted} relationships for user ${user_id}, ${flagged.length} flagged`,
      );

      return { inserted, flagged: flagged.length };
    } catch (err) {
      await this.dispatcher.updateSyncState(user_id, 'failed');
      throw err;
    }
  }
}
