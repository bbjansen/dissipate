/* eslint-disable max-lines, max-params, @typescript-eslint/no-explicit-any -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { REDIS_AUTH_CONNECTION } from '@dissipate/persistence/database/tokens';
import { XAuthRepository, CommunityUser } from '../x-auth/x-auth.repository';
import { XTokenCrypto } from '../x-auth/x-token.crypto';
import { GraphFetcher, GraphFetchResult } from './graph-fetcher';
import { GraphRepository } from './graph.repository';
import { ScanDispatcher } from './scan.dispatcher';
import { RabbitmqPublisher } from '@dissipate/common/rabbitmq/rabbitmq.publisher';

const LOCK_KEY = 'graph-scanner:running';
const LOCK_TTL_SECONDS = 25 * 60; // 25 minutes
const USER_DELAY_MS = 500;
const GRAPH_SYNC_INTERVAL_MS = 24 * 60 * 60 * 1000; // 24 hours

@Injectable()
export class GraphScanner {
  private readonly logger = new Logger(GraphScanner.name);
  private readonly clientId: string;
  private readonly clientSecret: string;

  constructor(
    private readonly config: ConfigService,
    private readonly repo: XAuthRepository,
    private readonly xTokenCrypto: XTokenCrypto,
    private readonly fetcher: GraphFetcher,
    private readonly graphRepo: GraphRepository,
    private readonly dispatcher: ScanDispatcher,
    private readonly rmq: RabbitmqPublisher,
    @Inject(REDIS_AUTH_CONNECTION) private readonly redis: Redis
  ) {
    this.clientId = this.config.get<string>('X_CLIENT_ID')!;
    this.clientSecret = this.config.get<string>('X_CLIENT_SECRET')!;
  }

  @Cron('*/30 * * * *')
  async cronScan(): Promise<void> {
    const acquired = await this.redis.set(LOCK_KEY, '1', 'EX', LOCK_TTL_SECONDS, 'NX');
    if (!acquired) {
      this.logger.debug('Graph scan already running, skipping');
      return;
    }

    try {
      const users = await this.repo.findTier2PlusUsers();
      this.logger.log(`Graph scan starting for ${users.length} users`);

      for (const user of users) {
        try {
          if (!this.isScanDue(user)) {
            continue;
          }
          await this.scanUserInternal(user);
        } catch (err) {
          this.logger.error(`Graph scan failed for user ${user.id}: ${err}`);
          await this.repo.updateSyncState(user.id, {
            graph_sync_error: String(err),
          });
        }
        await this.delay(USER_DELAY_MS);
      }
    } finally {
      await this.redis.del(LOCK_KEY);
    }
  }

  /**
   * On-demand scan for a single user. Bypasses the 24h cooldown check.
   * Called by ScanDispatcher.requestScan() and RadarController.
   */
  async scanUser(
    userId: string
  ): Promise<{ followers: number; following: number; flagged: number }> {
    const user = await this.repo.findById(userId);
    if (!user) {
      throw new Error(`User ${userId} not found`);
    }
    if (!user.x_tokens_encrypted) {
      throw new Error(`User ${userId} has no X tokens`);
    }

    return this.scanUserInternal(user);
  }

  private isScanDue(user: CommunityUser): boolean {
    const lastSynced = (user as any).graph_last_synced_at as Date | null;
    if (!lastSynced) return true;
    return Date.now() - lastSynced.getTime() > GRAPH_SYNC_INTERVAL_MS;
  }

  private async scanUserInternal(
    user: CommunityUser
  ): Promise<{ followers: number; following: number; flagged: number }> {
    const tokens = this.xTokenCrypto.decryptTokens(user.x_tokens_encrypted);
    let accessToken = tokens.access_token;

    // Update dispatcher state to in_progress
    await this.dispatcher.updateScanState(user.id, 'in_progress');

    try {
      // Clear any previous graph sync error
      await this.repo.updateSyncState(user.id, { graph_sync_error: null });

      // Fetch followers (paginated)
      const followerEntries = await this.fetchAllPages(
        user.x_user_id,
        accessToken,
        tokens.refresh_token,
        user,
        'followers'
      );

      // Re-read access token in case it was refreshed during follower fetch
      if (this.lastRefreshedToken) {
        accessToken = this.lastRefreshedToken;
        this.lastRefreshedToken = null;
      }

      // Fetch following (paginated)
      const followingEntries = await this.fetchAllPages(
        user.x_user_id,
        accessToken,
        tokens.refresh_token,
        user,
        'following'
      );

      // If both lists are empty, the API likely failed (402 credits, rate limit, etc.)
      // Throw so the dispatcher can fall back to Playwright collector
      const allEntries = [...followerEntries, ...followingEntries];
      if (allEntries.length === 0) {
        throw new Error(
          'X API returned 0 followers and 0 following — likely credits depleted or rate limited'
        );
      }

      // Upsert all relationships
      const inserted = await this.graphRepo.upsertRelationships(user.id, 'x_twitter', allEntries);

      // Cross-reference for flagged accounts
      const flagged = await this.graphRepo.getFlaggedAccounts(user.id);

      // Publish alerts for flagged accounts
      if (flagged.length > 0) {
        await this.publishFlaggedAlerts(user.id, flagged);
      }

      // Update sync timestamps
      await this.repo.updateSyncState(user.id, {
        graph_last_synced_at: new Date(),
        graph_sync_error: null,
      });

      // Update dispatcher state to complete
      await this.dispatcher.updateScanState(user.id, 'complete', inserted, flagged.length);

      this.logger.log(
        `Graph scan complete for user ${user.id}: ${followerEntries.length} followers, ${followingEntries.length} following, ${flagged.length} flagged`
      );

      return {
        followers: followerEntries.length,
        following: followingEntries.length,
        flagged: flagged.length,
      };
    } catch (err) {
      await this.dispatcher.updateScanState(user.id, 'failed');
      await this.repo.updateSyncState(user.id, {
        graph_sync_error: String(err),
      });
      throw err;
    }
  }

  /**
   * Tracks the last refreshed access token across pagination calls.
   * Reset to null before each full user scan.
   */
  private lastRefreshedToken: string | null = null;

  private async fetchAllPages(
    xUserId: string,
    accessToken: string,
    refreshToken: string,
    user: CommunityUser,
    direction: 'followers' | 'following'
  ): Promise<
    Array<{
      target_author_id: string;
      target_screen_name: string;
      target_followers?: number;
      target_following?: number;
      target_created_at?: Date;
      relationship: 'follows' | 'followed_by';
      source: string;
    }>
  > {
    const entries: Array<{
      target_author_id: string;
      target_screen_name: string;
      target_followers?: number;
      target_following?: number;
      target_created_at?: Date;
      relationship: 'follows' | 'followed_by';
      source: string;
    }> = [];

    let currentToken = accessToken;
    let paginationToken: string | undefined;
    const relationship: 'follows' | 'followed_by' =
      direction === 'following' ? 'follows' : 'followed_by';

    // Paginate through all results (safety cap at 50 pages = 50k accounts)
    for (let page = 0; page < 50; page++) {
      const fetchFn =
        direction === 'followers'
          ? this.fetcher.fetchFollowers.bind(this.fetcher)
          : this.fetcher.fetchFollowing.bind(this.fetcher);

      let result: GraphFetchResult = await fetchFn(xUserId, currentToken, paginationToken);

      // Handle token expiration — refresh and retry once
      if (result.status === 'token_expired') {
        const refreshed = await this.handleTokenRefresh(user, refreshToken);
        if (!refreshed) {
          this.logger.warn(`Token revoked for user ${user.id} during ${direction} fetch`);
          break;
        }
        currentToken = refreshed;
        this.lastRefreshedToken = refreshed;
        result = await fetchFn(xUserId, currentToken, paginationToken);
      }

      // Handle rate limiting — stop pagination, we'll resume next cycle
      if (result.status === 'rate_limited') {
        this.logger.warn(
          `Rate limited during ${direction} fetch for user ${user.id}, stopping pagination`
        );
        break;
      }

      if (result.status !== 'ok' || result.users.length === 0) {
        break;
      }

      for (const u of result.users) {
        const entry: {
          target_author_id: string;
          target_screen_name: string;
          target_followers?: number;
          target_following?: number;
          target_created_at?: Date;
          relationship: 'follows' | 'followed_by';
          source: string;
        } = {
          target_author_id: u.id,
          target_screen_name: u.username,
          relationship,
          source: 'graph_sync',
        };

        if (u.public_metrics) {
          entry.target_followers = u.public_metrics.followers_count;
          entry.target_following = u.public_metrics.following_count;
        }
        if (u.created_at) {
          entry.target_created_at = new Date(u.created_at);
        }

        entries.push(entry);
      }

      // No more pages
      if (!result.nextToken) {
        break;
      }
      paginationToken = result.nextToken;

      // Small delay between pages to be respectful of rate limits
      await this.delay(200);
    }

    return entries;
  }

  private async handleTokenRefresh(
    user: CommunityUser,
    refreshToken: string
  ): Promise<string | null> {
    const newTokens = await this.fetcher.refreshToken(
      refreshToken,
      this.clientId,
      this.clientSecret
    );
    if (!newTokens) {
      await this.repo.updateSyncState(user.id, {
        graph_sync_error: 'token_revoked',
      });
      this.logger.warn(`Token revoked for user ${user.id}`);
      return null;
    }

    const encrypted = this.xTokenCrypto.encryptTokens({
      access_token: newTokens.access_token,
      refresh_token: newTokens.refresh_token,
      expires_at: newTokens.expires_at,
    });
    await this.repo.updateSyncState(user.id, { x_tokens_encrypted: encrypted });
    return newTokens.access_token;
  }

  private async publishFlaggedAlerts(
    userId: string,
    flagged: Array<{
      target_author_id: string;
      screen_name: string | null;
      automation_score: number | null;
      coordination_score: number | null;
    }>
  ): Promise<void> {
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

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
