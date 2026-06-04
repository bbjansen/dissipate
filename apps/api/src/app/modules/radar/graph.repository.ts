import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { UserGraph } from '@dissipate/persistence/database/entities/user-graph.entity';

export interface GraphRelationshipInput {
  target_author_id: string;
  target_screen_name?: string;
  target_followers?: number;
  target_following?: number;
  target_created_at?: Date;
  relationship: 'follows' | 'followed_by';
  source?: string;
}

/**
 * Write-side of the user_graph table. Read-side projections live in
 * {@link GraphQueryReadModel}. This split (per spec §3.6 R1) keeps the
 * orchestrator's upsert path independent of the analytical aggregations
 * the dashboard / Tier-1 overlay consumes.
 */
@Injectable()
export class GraphRepository {
  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  /**
   * Insert or update graph relationships for a user. Uses the unique
   * index on `(user_id, target_author_id)` for upsert behaviour.
   */
  async upsertRelationships(
    userId: string,
    platform: 'x_twitter',
    entries: GraphRelationshipInput[]
  ): Promise<number> {
    if (entries.length === 0) return 0;
    const repo = this.ds.getRepository(UserGraph);
    let inserted = 0;
    for (const entry of entries) {
      await repo
        .createQueryBuilder()
        .insert()
        .into(UserGraph)
        .values({
          user_id: userId,
          platform,
          target_author_id: entry.target_author_id,
          target_screen_name: entry.target_screen_name ?? null,
          target_followers: entry.target_followers ?? null,
          target_following: entry.target_following ?? null,
          target_created_at: entry.target_created_at ?? null,
          relationship: entry.relationship,
          source: entry.source ?? 'graph_sync',
        } as unknown as Partial<UserGraph>)
        .orUpdate(
          [
            'relationship',
            'target_screen_name',
            'target_followers',
            'target_following',
            'discovered_at',
          ],
          ['user_id', 'target_author_id']
        )
        .setParameter('discovered_at', () => 'now()')
        .execute();
      inserted++;
    }
    return inserted;
  }

  /**
   * Upsert an interaction edge into user_graph. Called from
   * POST /v1/shield/interactions (extension reports).
   */
  // eslint-disable-next-line max-params -- SQL contract: 5 columns are arguments, not orchestration state.
  async upsertInteraction(
    userId: string,
    platform: 'x_twitter',
    targetAuthorId: string,
    interactionType: string,
    observedAt: string
  ): Promise<void> {
    const observedDate = new Date(observedAt);
    await this.ds
      .getRepository(UserGraph)
      .createQueryBuilder()
      .insert()
      .into(UserGraph)
      .values({
        user_id: userId,
        platform,
        target_author_id: targetAuthorId,
        relationship: interactionType,
        discovered_at: observedDate,
        source: 'extension',
      } as unknown as Partial<UserGraph>)
      .orUpdate(['relationship', 'discovered_at', 'source'], ['user_id', 'target_author_id'])
      .execute();
  }
}
