import { Injectable, Logger } from '@nestjs/common';
import { XAuthRepository, type CommunityUser } from '../x-auth/x-auth.repository.js';
import { XCommunityTokenRefresher } from '../x-auth/x-community-token.refresher.js';
import { XTokenCrypto } from '../x-auth/x-token.crypto.js';
import { delay } from '@dissipate/common/utils/delay.util';
import { GraphFetcher, type GraphFetchResult } from './graph-fetcher.js';
import {
  GraphFetchResultProcessor,
  type GraphFetchEntry,
  type ProcessedScanResult,
} from './graph-fetch-result.processor.js';
import { ScanDispatcher } from './scan.dispatcher.js';

const MAX_PAGES = 50;
const PAGE_DELAY_MS = 200;

interface PaginationContext {
  user: CommunityUser;
  xUserId: string;
  direction: 'followers' | 'following';
}

/**
 * Per-user graph sync: paginates followers + following from the X API,
 * delegates token refresh to {@link XCommunityTokenRefresher}, hands
 * the assembled entry list to
 * {@link GraphFetchResultProcessor.persistAndAlert}, and updates the
 * dispatcher's scan state.
 *
 * Facade composition (5 deps including XAuthRepository for state
 * updates) — exempt per spec §3.6 facade rule.
 */
@Injectable()
export class UserGraphSyncer {
  private readonly logger = new Logger(UserGraphSyncer.name);
  private lastRefreshedToken: string | null = null;

  // eslint-disable-next-line max-params -- facade composing fetch + token-refresh + result-processing + dispatcher state; exempt per spec §3.6.
  constructor(
    private readonly repo: XAuthRepository,
    private readonly fetcher: GraphFetcher,
    private readonly crypto: XTokenCrypto,
    private readonly tokenRefresher: XCommunityTokenRefresher,
    private readonly processor: GraphFetchResultProcessor,
    private readonly dispatcher: ScanDispatcher
  ) {}

  async sync(user: CommunityUser): Promise<ProcessedScanResult> {
    const tokens = this.crypto.decryptTokens(user.x_tokens_encrypted);
    let accessToken = tokens.access_token;

    await this.dispatcher.updateScanState(user.id, 'in_progress');

    try {
      await this.repo.updateSyncState(user.id, { graph_sync_error: null });

      const followerEntries = await this.fetchAllPages(accessToken, tokens.refresh_token, {
        user,
        xUserId: user.x_user_id,
        direction: 'followers',
      });

      if (this.lastRefreshedToken) {
        accessToken = this.lastRefreshedToken;
        this.lastRefreshedToken = null;
      }

      const followingEntries = await this.fetchAllPages(accessToken, tokens.refresh_token, {
        user,
        xUserId: user.x_user_id,
        direction: 'following',
      });

      const allEntries = [...followerEntries, ...followingEntries];
      if (allEntries.length === 0) {
        throw new Error(
          'X API returned 0 followers and 0 following — likely credits depleted or rate limited'
        );
      }

      const result = await this.processor.persistAndAlert(user.id, allEntries);

      await this.repo.updateSyncState(user.id, {
        graph_last_synced_at: new Date(),
        graph_sync_error: null,
      });

      await this.dispatcher.updateScanState(user.id, 'complete', result.inserted, result.flagged);
      this.logger.log(
        `Graph scan complete for user ${user.id}: ${result.followers} followers, ${result.following} following, ${result.flagged} flagged`
      );
      return result;
    } catch (err) {
      await this.dispatcher.updateScanState(user.id, 'failed');
      await this.repo.updateSyncState(user.id, { graph_sync_error: String(err) });
      throw err;
    }
  }

  private async fetchAllPages(
    initialAccessToken: string,
    refreshToken: string,
    ctx: PaginationContext
  ): Promise<GraphFetchEntry[]> {
    const entries: GraphFetchEntry[] = [];
    let currentToken = initialAccessToken;
    let paginationToken: string | undefined;
    const relationship: GraphFetchEntry['relationship'] =
      ctx.direction === 'following' ? 'follows' : 'followed_by';
    const fetchFn =
      ctx.direction === 'followers'
        ? this.fetcher.fetchFollowers.bind(this.fetcher)
        : this.fetcher.fetchFollowing.bind(this.fetcher);

    for (let page = 0; page < MAX_PAGES; page++) {
      let result: GraphFetchResult = await fetchFn(ctx.xUserId, currentToken, paginationToken);

      if (result.status === 'token_expired') {
        const refreshed = await this.tokenRefresher.refresh({
          user: ctx.user,
          refreshToken,
          failureMarker: 'graph_sync_error',
        });
        if (!refreshed) {
          this.logger.warn(`Token revoked for user ${ctx.user.id} during ${ctx.direction} fetch`);
          break;
        }
        currentToken = refreshed;
        this.lastRefreshedToken = refreshed;
        result = await fetchFn(ctx.xUserId, currentToken, paginationToken);
      }

      if (result.status === 'rate_limited') {
        this.logger.warn(
          `Rate limited during ${ctx.direction} fetch for user ${ctx.user.id}, stopping pagination`
        );
        break;
      }

      if (result.status !== 'ok' || result.users.length === 0) {
        break;
      }

      for (const u of result.users) {
        const entry: GraphFetchEntry = {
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

      if (!result.nextToken) break;
      paginationToken = result.nextToken;
      await delay(PAGE_DELAY_MS);
    }

    return entries;
  }
}
