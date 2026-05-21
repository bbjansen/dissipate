import { Injectable, Inject } from '@nestjs/common';
import { eq, and, sql, count } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DRIZZLE_CONNECTION } from '../../../../../../infrastructure/database/tokens';
import { userGraph } from '../../../../../../infrastructure/database/schema/user-graph.schema';
import { communityUsers } from '../../../../../../infrastructure/database/schema/community-users.schema';

@Injectable()
export class GraphRepository {
  constructor(
    @Inject(DRIZZLE_CONNECTION) private readonly db: NodePgDatabase,
  ) {}

  /**
   * Insert or update graph relationships for a user.
   * Uses the unique index on (user_id, target_author_id) for upsert behavior.
   */
  async upsertRelationships(
    userId: string,
    platform: 'x_twitter',
    entries: Array<{
      target_author_id: string;
      target_screen_name?: string;
      target_followers?: string;
      target_following?: string;
      target_created_at?: string;
      relationship: 'follows' | 'followed_by';
      source?: string;
    }>,
  ): Promise<number> {
    if (entries.length === 0) return 0;

    let inserted = 0;

    // Batch insert with ON CONFLICT DO UPDATE on the unique (user_id, target_author_id) index
    for (const entry of entries) {
      await this.db
        .insert(userGraph)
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
        })
        .onConflictDoUpdate({
          target: [userGraph.user_id, userGraph.target_author_id],
          set: {
            relationship: entry.relationship,
            target_screen_name: entry.target_screen_name ?? null,
            target_followers: entry.target_followers ?? null,
            target_following: entry.target_following ?? null,
            discovered_at: sql`now()`,
          },
        });
      inserted++;
    }

    return inserted;
  }

  /** Get graph summary counts for a user. */
  async getGraphSummary(userId: string): Promise<{
    followers_count: number;
    following_count: number;
    flagged_count: number;
  }> {
    const followersResult = await this.db
      .select({ count: count() })
      .from(userGraph)
      .where(and(eq(userGraph.user_id, userId), eq(userGraph.relationship, 'followed_by')));

    const followingResult = await this.db
      .select({ count: count() })
      .from(userGraph)
      .where(and(eq(userGraph.user_id, userId), eq(userGraph.relationship, 'follows')));

    // Cross-reference against accounts table for flagged accounts
    // An account is "flagged" when automation_score > 0.7 OR coordination_score > 0.7
    const flaggedResult = await this.db.execute(sql`
      SELECT COUNT(DISTINCT ug.target_author_id) as count
      FROM user_graph ug
      INNER JOIN accounts a ON a.platform_author_id = ug.target_author_id
      WHERE ug.user_id = ${userId}
        AND (a.automation_score > 0.7 OR a.coordination_score > 0.7)
    `);

    return {
      followers_count: Number(followersResult[0]?.count ?? 0),
      following_count: Number(followingResult[0]?.count ?? 0),
      flagged_count: Number(flaggedResult.rows?.[0]?.count ?? 0),
    };
  }

  /**
   * Get flagged accounts in a user's graph.
   * Returns accounts that exist in both user_graph and accounts tables
   * where the account has high automation or coordination scores.
   */
  async getFlaggedAccounts(userId: string): Promise<Array<{
    target_author_id: string;
    screen_name: string | null;
    relationship: string;
    automation_score: number | null;
    coordination_score: number | null;
    campaign_ids: string[];
    discovered_at: Date;
  }>> {
    /* eslint-disable @typescript-eslint/no-explicit-any */
    const result = await this.db.execute(sql`
      SELECT
        ug.target_author_id,
        ug.target_screen_name as screen_name,
        ug.relationship,
        a.automation_score,
        a.coordination_score,
        COALESCE(
          (SELECT array_agg(DISTINCT cm.campaign_id)
           FROM campaign_members cm
           WHERE cm.platform_author_id = ug.target_author_id),
          ARRAY[]::uuid[]
        ) AS campaign_ids,
        ug.discovered_at
      FROM user_graph ug
      INNER JOIN accounts a ON a.platform_author_id = ug.target_author_id
      WHERE ug.user_id = ${userId}
        AND (a.automation_score > 0.7 OR a.coordination_score > 0.7)
      ORDER BY GREATEST(COALESCE(a.automation_score, 0), COALESCE(a.coordination_score, 0)) DESC
      LIMIT 500
    `);

    return (result.rows ?? []).map((row: any) => ({
      target_author_id: row.target_author_id,
      screen_name: row.screen_name,
      relationship: row.relationship,
      automation_score: row.automation_score ? Number(row.automation_score) : null,
      coordination_score: row.coordination_score ? Number(row.coordination_score) : null,
      campaign_ids: row.campaign_ids ?? [],
      discovered_at: new Date(row.discovered_at),
    }));
  }

  /**
   * Get globally flagged accounts regardless of any user's graph.
   * Returns the top N most dangerous accounts from the accounts table,
   * ordered by their highest score. Used for Tier 1 overlay protection
   * and as a supplement when a user's graph is empty.
   */
  async getGlobalThreats(limit: number): Promise<Array<{
    target_author_id: string;
    screen_name: string | null;
    automation_score: number | null;
    coordination_score: number | null;
    campaign_ids: string[];
    discovered_at: Date;
  }>> {
    /* eslint-disable @typescript-eslint/no-explicit-any */
    const result = await this.db.execute(sql`
      SELECT
        a.platform_author_id AS target_author_id,
        (SELECT ug.target_screen_name
         FROM user_graph ug
         WHERE ug.target_author_id = a.platform_author_id
           AND ug.target_screen_name IS NOT NULL
         LIMIT 1) AS screen_name,
        a.automation_score,
        a.coordination_score,
        ARRAY[]::uuid[] AS campaign_ids,
        NOW() AS discovered_at
      FROM accounts a
      WHERE (a.automation_score > 0.7 OR a.coordination_score > 0.7)
      ORDER BY GREATEST(COALESCE(a.automation_score, 0), COALESCE(a.coordination_score, 0)) DESC
      LIMIT ${limit}
    `);

    return (result.rows ?? []).map((row: any) => ({
      target_author_id: row.target_author_id,
      screen_name: row.screen_name,
      automation_score: row.automation_score ? Number(row.automation_score) : null,
      coordination_score: row.coordination_score ? Number(row.coordination_score) : null,
      campaign_ids: row.campaign_ids ?? [],
      discovered_at: new Date(row.discovered_at),
    }));
  }

  /**
   * Upsert an interaction edge into user_graph.
   * Called from POST /v1/shield/interactions (extension reports).
   */
  async upsertInteraction(
    userId: string,
    platform: 'x_twitter',
    targetAuthorId: string,
    interactionType: string,
    observedAt: string,
  ): Promise<void> {
    await this.db
      .insert(userGraph)
      .values({
        user_id: userId,
        platform,
        target_author_id: targetAuthorId,
        relationship: interactionType,
        discovered_at: new Date(observedAt),
        source: 'extension',
      })
      .onConflictDoUpdate({
        target: [userGraph.user_id, userGraph.target_author_id],
        set: {
          relationship: interactionType,
          discovered_at: new Date(observedAt),
          source: 'extension',
        },
      });
  }

  /**
   * Get scan coverage stats: scanned counts from user_graph vs total network
   * size from community_users (x_followers_count + x_following_count).
   */
  async getScanCoverage(userId: string): Promise<{
    total_network_size: number | null;
    total_followers: number | null;
    total_following: number | null;
    scanned_count: number;
    scanned_followers: number;
    scanned_following: number;
    scan_coverage_pct: number | null;
  }> {
    // Get the user's X profile follower/following counts from community_users
    const profileResult = await this.db
      .select({
        x_followers_count: communityUsers.x_followers_count,
        x_following_count: communityUsers.x_following_count,
      })
      .from(communityUsers)
      .where(eq(communityUsers.id, userId))
      .limit(1);

    const profile = profileResult[0] ?? null;
    const totalFollowers = profile?.x_followers_count ?? null;
    const totalFollowing = profile?.x_following_count ?? null;
    const totalNetworkSize =
      totalFollowers !== null && totalFollowing !== null
        ? totalFollowers + totalFollowing
        : null;

    // Count scanned entries by relationship type (from graph_sync source)
    const scannedFollowersResult = await this.db
      .select({ count: count() })
      .from(userGraph)
      .where(
        and(
          eq(userGraph.user_id, userId),
          eq(userGraph.relationship, 'followed_by'),
          eq(userGraph.source, 'graph_sync'),
        ),
      );

    const scannedFollowingResult = await this.db
      .select({ count: count() })
      .from(userGraph)
      .where(
        and(
          eq(userGraph.user_id, userId),
          eq(userGraph.relationship, 'follows'),
          eq(userGraph.source, 'graph_sync'),
        ),
      );

    const scannedFollowers = Number(scannedFollowersResult[0]?.count ?? 0);
    const scannedFollowing = Number(scannedFollowingResult[0]?.count ?? 0);
    const scannedCount = scannedFollowers + scannedFollowing;

    const scanCoveragePct =
      totalNetworkSize !== null && totalNetworkSize > 0
        ? Math.round((scannedCount / totalNetworkSize) * 1000) / 10
        : null;

    return {
      total_network_size: totalNetworkSize,
      total_followers: totalFollowers,
      total_following: totalFollowing,
      scanned_count: scannedCount,
      scanned_followers: scannedFollowers,
      scanned_following: scannedFollowing,
      scan_coverage_pct: scanCoveragePct,
    };
  }

  /**
   * Reverse lookup: find all users who have a given target in their graph.
   * Used by Shield worker to determine which users to notify when an account is flagged.
   */
  async getUsersWithTarget(targetAuthorId: string): Promise<string[]> {
    const result = await this.db
      .select({ user_id: userGraph.user_id })
      .from(userGraph)
      .where(eq(userGraph.target_author_id, targetAuthorId));

    return result.map((r) => r.user_id);
  }
}
