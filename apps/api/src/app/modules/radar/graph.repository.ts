/* eslint-disable max-params -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { UserGraph } from '@dissipate/persistence/database/entities/user-graph.entity';
import { CommunityUser } from '@dissipate/persistence/database/entities/community-user.entity';

@Injectable()
export class GraphRepository {
  constructor(@InjectDataSource() private readonly ds: DataSource) {}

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
      target_followers?: number;
      target_following?: number;
      target_created_at?: Date;
      relationship: 'follows' | 'followed_by';
      source?: string;
    }>
  ): Promise<number> {
    if (entries.length === 0) return 0;

    const repo = this.ds.getRepository(UserGraph);
    let inserted = 0;

    // Batch insert with ON CONFLICT DO UPDATE on the unique (user_id, target_author_id) index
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

  /** Get graph summary counts for a user. */
  async getGraphSummary(userId: string): Promise<{
    followers_count: number;
    following_count: number;
    flagged_count: number;
  }> {
    const repo = this.ds.getRepository(UserGraph);

    const followersCount = await repo.count({
      where: { user_id: userId, relationship: 'followed_by' },
    });

    const followingCount = await repo.count({
      where: { user_id: userId, relationship: 'follows' },
    });

    // Cross-reference against accounts table for flagged accounts
    // An account is "flagged" when automation_score > 0.7 OR coordination_score > 0.7
    const flaggedResult: Array<{ count: string }> = await this.ds.query(
      `SELECT COUNT(DISTINCT ug.target_author_id) AS count
       FROM user_graph ug
       INNER JOIN accounts a ON a.platform_author_id = ug.target_author_id
       WHERE ug.user_id = $1
         AND (a.automation_score > 0.7 OR a.coordination_score > 0.7)`,
      [userId]
    );

    return {
      followers_count: followersCount,
      following_count: followingCount,
      flagged_count: Number(flaggedResult[0]?.count ?? 0),
    };
  }

  /**
   * Get flagged accounts in a user's graph.
   * Returns accounts that exist in both user_graph and accounts tables
   * where the account has high automation or coordination scores.
   */
  async getFlaggedAccounts(userId: string): Promise<
    Array<{
      target_author_id: string;
      screen_name: string | null;
      relationship: string;
      automation_score: number | null;
      coordination_score: number | null;
      campaign_ids: string[];
      discovered_at: Date;
    }>
  > {
    const rows: Array<{
      target_author_id: string;
      screen_name: string | null;
      relationship: string;
      automation_score: number | string | null;
      coordination_score: number | string | null;
      campaign_ids: string[] | null;
      discovered_at: Date | string;
    }> = await this.ds.query(
      `SELECT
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
      WHERE ug.user_id = $1
        AND (a.automation_score > 0.7 OR a.coordination_score > 0.7)
      ORDER BY GREATEST(COALESCE(a.automation_score, 0), COALESCE(a.coordination_score, 0)) DESC
      LIMIT 500`,
      [userId]
    );

    return rows.map((row) => ({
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
  async getGlobalThreats(limit: number): Promise<
    Array<{
      target_author_id: string;
      screen_name: string | null;
      automation_score: number | null;
      coordination_score: number | null;
      campaign_ids: string[];
      discovered_at: Date;
    }>
  > {
    const rows: Array<{
      target_author_id: string;
      screen_name: string | null;
      automation_score: number | string | null;
      coordination_score: number | string | null;
      campaign_ids: string[] | null;
      discovered_at: Date | string;
    }> = await this.ds.query(
      `SELECT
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
      LIMIT $1`,
      [limit]
    );

    return rows.map((row) => ({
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
    const profile = await this.ds.getRepository(CommunityUser).findOne({
      where: { id: userId },
      select: ['x_followers_count', 'x_following_count'],
    });

    const totalFollowers = profile?.x_followers_count ?? null;
    const totalFollowing = profile?.x_following_count ?? null;
    const totalNetworkSize =
      totalFollowers !== null && totalFollowing !== null ? totalFollowers + totalFollowing : null;

    const graphRepo = this.ds.getRepository(UserGraph);

    const scannedFollowers = await graphRepo.count({
      where: {
        user_id: userId,
        relationship: 'followed_by',
        source: 'graph_sync',
      },
    });

    const scannedFollowing = await graphRepo.count({
      where: {
        user_id: userId,
        relationship: 'follows',
        source: 'graph_sync',
      },
    });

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
    const rows = await this.ds.getRepository(UserGraph).find({
      where: { target_author_id: targetAuthorId },
      select: ['user_id'],
    });

    return rows.map((r) => r.user_id);
  }
}
