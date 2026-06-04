import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { UserGraph } from '@dissipate/persistence/database/entities/user-graph.entity';
import { CommunityUser } from '@dissipate/persistence/database/entities/community-user.entity';

export interface GraphSummary {
  followers_count: number;
  following_count: number;
  flagged_count: number;
}

export interface FlaggedAccountRow {
  target_author_id: string;
  screen_name: string | null;
  relationship: string;
  automation_score: number | null;
  coordination_score: number | null;
  campaign_ids: string[];
  discovered_at: Date;
}

export interface GlobalThreatRow {
  target_author_id: string;
  screen_name: string | null;
  automation_score: number | null;
  coordination_score: number | null;
  campaign_ids: string[];
  discovered_at: Date;
}

export interface ScanCoverage {
  total_network_size: number | null;
  total_followers: number | null;
  total_following: number | null;
  scanned_count: number;
  scanned_followers: number;
  scanned_following: number;
  scan_coverage_pct: number | null;
}

/**
 * Read-side projection over `user_graph` + `accounts` + `community_users`.
 * Owns the analytical aggregations that the write-side
 * {@link GraphRepository} doesn't need.
 */
@Injectable()
export class GraphQueryReadModel {
  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  async getGraphSummary(userId: string): Promise<GraphSummary> {
    const repo = this.ds.getRepository(UserGraph);
    const followersCount = await repo.count({
      where: { user_id: userId, relationship: 'followed_by' },
    });
    const followingCount = await repo.count({
      where: { user_id: userId, relationship: 'follows' },
    });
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

  async getFlaggedAccounts(userId: string): Promise<FlaggedAccountRow[]> {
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

  async getGlobalThreats(limit: number): Promise<GlobalThreatRow[]> {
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

  async getScanCoverage(userId: string): Promise<ScanCoverage> {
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
      where: { user_id: userId, relationship: 'followed_by', source: 'graph_sync' },
    });
    const scannedFollowing = await graphRepo.count({
      where: { user_id: userId, relationship: 'follows', source: 'graph_sync' },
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

  async getUsersWithTarget(targetAuthorId: string): Promise<string[]> {
    const rows = await this.ds.getRepository(UserGraph).find({
      where: { target_author_id: targetAuthorId },
      select: ['user_id'],
    });
    return rows.map((r) => r.user_id);
  }
}
