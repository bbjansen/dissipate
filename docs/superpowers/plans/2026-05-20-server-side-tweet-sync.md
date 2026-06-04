# Server-Side Tweet Sync Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fetch and process community users' tweets server-side via stored X OAuth tokens — initial 7-day batch on login, then every 30 minutes via cron with historical backfill.

**Architecture:** New `tweet-sync` NestJS module with a cron-driven service that iterates over Tier 2+ community users, decrypts their X tokens, fetches tweets via X API v2, transforms them into the existing `RawObservation` format, and submits them to the observation ingestion pipeline. Redis lock prevents overlapping cron cycles. Token refresh is handled automatically.

**Tech Stack:** NestJS 10, @nestjs/schedule (already installed v4.0.2), X API v2, ioredis, Drizzle ORM, existing observation pipeline.

**Spec:** `docs/superpowers/specs/2026-05-20-server-side-tweet-sync-design.md`

---

## File Map

### New files

| File                                                                         | Purpose                                                                |
| ---------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `apps/api/src/app/modules/tweet-sync/tweet-sync.module.ts`                   | NestJS module registration                                             |
| `apps/api/src/app/modules/tweet-sync/tweet-sync.service.ts`                  | Cron orchestrator — iterates users, calls fetcher, submits to pipeline |
| `apps/api/src/app/modules/tweet-sync/tweet-fetcher.ts`                       | X API v2 client — fetch tweets, handle pagination, rate limits         |
| `apps/api/src/app/modules/tweet-sync/tweet-transformer.ts`                   | X API tweet → RawObservation conversion                                |
| `apps/api/test/unit/tweet-sync/tweet-fetcher.spec.ts`                        | Fetcher unit tests                                                     |
| `apps/api/test/unit/tweet-sync/tweet-transformer.spec.ts`                    | Transformer unit tests                                                 |
| `apps/api/test/unit/tweet-sync/tweet-sync.service.spec.ts`                   | Cron service unit tests                                                |
| `src/infrastructure/database/migrations/0011_community_users_tweet_sync.sql` | Migration for sync columns                                             |

### Modified files

| File                                                       | Change                                    |
| ---------------------------------------------------------- | ----------------------------------------- |
| `infrastructure/database/schema/community-users.schema.ts` | Add 5 tweet sync columns                  |
| `apps/api/src/app/modules/x-auth/x-auth.service.ts`        | Trigger initial sync after OAuth callback |
| `apps/api/src/app/modules/x-auth/x-auth.repository.ts`     | Add updateSyncState method                |
| `apps/api/src/app.module.ts`                               | Import TweetSyncModule                    |

---

## Task 1: Schema — Add Tweet Sync Columns

**Files:**

- Modify: `infrastructure/database/schema/community-users.schema.ts`
- Modify: `src/infrastructure/database/schema/community-users.schema.ts` (drizzle-kit copy)
- Create: `src/infrastructure/database/migrations/0011_community_users_tweet_sync.sql`

- [ ] **Step 1: Add columns to Drizzle schema**

Add after the `preferences` column in both `infrastructure/database/schema/community-users.schema.ts` and `src/infrastructure/database/schema/community-users.schema.ts`:

```typescript
  // Tweet sync state
  tweet_sync_cursor:        text('tweet_sync_cursor'),
  tweet_backfill_cursor:    text('tweet_backfill_cursor'),
  tweet_backfill_complete:  boolean('tweet_backfill_complete').notNull().default(false),
  tweet_last_synced_at:     timestamp('tweet_last_synced_at', { withTimezone: true }),
  tweet_sync_error:         text('tweet_sync_error'),
```

- [ ] **Step 2: Create migration file**

Create `src/infrastructure/database/migrations/0011_community_users_tweet_sync.sql`:

```sql
ALTER TABLE community_users ADD COLUMN IF NOT EXISTS tweet_sync_cursor TEXT;
ALTER TABLE community_users ADD COLUMN IF NOT EXISTS tweet_backfill_cursor TEXT;
ALTER TABLE community_users ADD COLUMN IF NOT EXISTS tweet_backfill_complete BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE community_users ADD COLUMN IF NOT EXISTS tweet_last_synced_at TIMESTAMPTZ;
ALTER TABLE community_users ADD COLUMN IF NOT EXISTS tweet_sync_error TEXT;
```

- [ ] **Step 3: Run migration in Docker**

```bash
docker exec dissipate-api node -r @swc-node/register -e "
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const fs = require('fs');
const sql = fs.readFileSync('/app/src/infrastructure/database/migrations/0011_community_users_tweet_sync.sql', 'utf8');
const stmts = sql.split(';').map(s => s.trim()).filter(Boolean);
(async () => { for (const s of stmts) { await pool.query(s); console.log('OK'); } pool.end(); })();
"
```

- [ ] **Step 4: Commit**

```bash
git add infrastructure/database/schema/community-users.schema.ts src/infrastructure/database/schema/community-users.schema.ts src/infrastructure/database/migrations/0011_community_users_tweet_sync.sql
git commit -m "feat(db): add tweet sync columns to community_users"
```

---

## Task 2: Tweet Transformer

**Files:**

- Create: `apps/api/src/app/modules/tweet-sync/tweet-transformer.ts`
- Create: `apps/api/test/unit/tweet-sync/tweet-transformer.spec.ts`

- [ ] **Step 1: Write the failing test**

Create `apps/api/test/unit/tweet-sync/tweet-transformer.spec.ts`:

```typescript
import { describe, it, expect } from 'vitest';

vi.mock('@nestjs/common', () => ({
  Injectable: () => (target: any) => target,
}));

const { TweetTransformer } = await import('../../../src/app/modules/tweet-sync/tweet-transformer');

describe('TweetTransformer', () => {
  const transformer = new TweetTransformer();

  it('transforms a basic tweet to RawObservation', () => {
    const tweet = {
      id: '1234567890',
      text: 'Hello world #test',
      created_at: '2026-05-20T12:00:00.000Z',
      author_id: '9876543210',
      lang: 'en',
      source: 'Twitter Web App',
      conversation_id: '1234567890',
      possibly_sensitive: false,
      public_metrics: {
        like_count: 5,
        retweet_count: 2,
        reply_count: 1,
        quote_count: 0,
        impression_count: 100,
      },
      entities: {
        hashtags: [{ tag: 'test' }],
        urls: [{ expanded_url: 'https://example.com' }],
      },
    };

    const author = {
      id: '9876543210',
      username: 'testuser',
      created_at: '2020-01-01T00:00:00.000Z',
      public_metrics: { followers_count: 100, following_count: 50 },
    };

    const result = transformer.transform(tweet, author);

    expect(result.platform).toBe('x');
    expect(result.post_id).toBe('1234567890');
    expect(result.author_id).toBe('9876543210');
    expect(result.obs_type).toBe('post');
    expect(result.raw_text).toBe('Hello world #test');
    expect(result.text_length).toBe(17);
    expect(result.language).toBe('en');
    expect(result.likes).toBe(5);
    expect(result.reposts).toBe(2);
    expect(result.replies).toBe(1);
    expect(result.quotes).toBe(0);
    expect(result.views).toBe(100);
    expect(result.hashtags).toEqual(['test']);
    expect(result.urls).toEqual(['https://example.com']);
    expect(result.source_app).toBe('Twitter Web App');
    expect(result.followers).toBe(100);
    expect(result.following).toBe(50);
  });

  it('detects reply type', () => {
    const tweet = {
      id: '111',
      text: '@someone reply',
      created_at: '2026-05-20T12:00:00.000Z',
      author_id: '222',
      lang: 'en',
      conversation_id: '999',
      in_reply_to_user_id: '333',
      referenced_tweets: [{ type: 'replied_to', id: '999' }],
      public_metrics: {
        like_count: 0,
        retweet_count: 0,
        reply_count: 0,
        quote_count: 0,
        impression_count: 0,
      },
    };

    const result = transformer.transform(tweet, {
      id: '222',
      username: 'u',
      public_metrics: { followers_count: 0, following_count: 0 },
    });
    expect(result.obs_type).toBe('reply');
    expect(result.reply_to_id).toBe('999');
    expect(result.cascade_depth).toBe(1);
  });

  it('detects repost type', () => {
    const tweet = {
      id: '111',
      text: 'RT @someone: original',
      created_at: '2026-05-20T12:00:00.000Z',
      author_id: '222',
      lang: 'en',
      conversation_id: '111',
      referenced_tweets: [{ type: 'retweeted', id: '888' }],
      public_metrics: {
        like_count: 0,
        retweet_count: 0,
        reply_count: 0,
        quote_count: 0,
        impression_count: 0,
      },
    };

    const result = transformer.transform(tweet, {
      id: '222',
      username: 'u',
      public_metrics: { followers_count: 0, following_count: 0 },
    });
    expect(result.obs_type).toBe('repost');
    expect(result.repost_of_id).toBe('888');
  });

  it('detects quote type', () => {
    const tweet = {
      id: '111',
      text: 'My take on this',
      created_at: '2026-05-20T12:00:00.000Z',
      author_id: '222',
      lang: 'en',
      conversation_id: '111',
      referenced_tweets: [{ type: 'quoted', id: '777' }],
      public_metrics: {
        like_count: 0,
        retweet_count: 0,
        reply_count: 0,
        quote_count: 0,
        impression_count: 0,
      },
    };

    const result = transformer.transform(tweet, {
      id: '222',
      username: 'u',
      public_metrics: { followers_count: 0, following_count: 0 },
    });
    expect(result.obs_type).toBe('quote');
    expect(result.repost_of_id).toBe('777');
  });

  it('extracts media URLs', () => {
    const tweet = {
      id: '111',
      text: 'pic',
      created_at: '2026-05-20T12:00:00.000Z',
      author_id: '222',
      lang: 'en',
      conversation_id: '111',
      public_metrics: {
        like_count: 0,
        retweet_count: 0,
        reply_count: 0,
        quote_count: 0,
        impression_count: 0,
      },
      attachments: { media_keys: ['m1', 'm2'] },
    };

    const includes = {
      media: [
        { media_key: 'm1', url: 'https://pbs.twimg.com/media/a.jpg', type: 'photo' },
        { media_key: 'm2', url: 'https://pbs.twimg.com/media/b.jpg', type: 'photo' },
      ],
    };

    const result = transformer.transform(
      tweet,
      { id: '222', username: 'u', public_metrics: { followers_count: 0, following_count: 0 } },
      includes
    );
    expect(result.media_urls).toEqual([
      'https://pbs.twimg.com/media/a.jpg',
      'https://pbs.twimg.com/media/b.jpg',
    ]);
    expect(result.media_count).toBe(2);
    expect(result.has_media).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd apps/api && npx vitest run test/unit/tweet-sync/tweet-transformer.spec.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement TweetTransformer**

Create `apps/api/src/app/modules/tweet-sync/tweet-transformer.ts`:

```typescript
import { Injectable } from '@nestjs/common';

export interface RawObservation {
  platform: 'x';
  post_id: string;
  author_id: string;
  observed_at: string;
  obs_type: 'post' | 'reply' | 'repost' | 'quote';
  raw_text: string;
  text_length: number;
  language: string;
  likes: number;
  reposts: number;
  replies: number;
  quotes: number;
  views: number;
  hashtags: string[];
  urls: string[];
  media_urls: string[];
  media_count: number;
  has_url: boolean;
  has_media: boolean;
  source_app: string;
  conversation_id: string;
  reply_to_id?: string;
  repost_of_id?: string;
  cascade_depth: number;
  possibly_sensitive: boolean;
  account_creation_date?: string;
  followers: number;
  following: number;
}

export interface XApiTweet {
  id: string;
  text: string;
  created_at: string;
  author_id: string;
  lang?: string;
  source?: string;
  conversation_id?: string;
  in_reply_to_user_id?: string;
  possibly_sensitive?: boolean;
  referenced_tweets?: { type: 'retweeted' | 'quoted' | 'replied_to'; id: string }[];
  public_metrics?: {
    like_count: number;
    retweet_count: number;
    reply_count: number;
    quote_count: number;
    impression_count: number;
  };
  entities?: {
    hashtags?: { tag: string }[];
    urls?: { expanded_url: string }[];
    mentions?: { username: string }[];
  };
  attachments?: { media_keys?: string[] };
}

export interface XApiUser {
  id: string;
  username: string;
  created_at?: string;
  public_metrics?: { followers_count: number; following_count: number };
}

export interface XApiIncludes {
  media?: { media_key: string; url?: string; preview_image_url?: string; type: string }[];
  users?: XApiUser[];
  tweets?: XApiTweet[];
}

@Injectable()
export class TweetTransformer {
  transform(tweet: XApiTweet, author: XApiUser, includes?: XApiIncludes): RawObservation {
    const obsType = this.resolveObsType(tweet);
    const metrics = tweet.public_metrics;
    const mediaKeys = tweet.attachments?.media_keys ?? [];
    const mediaUrls = this.resolveMediaUrls(mediaKeys, includes);

    return {
      platform: 'x',
      post_id: tweet.id,
      author_id: tweet.author_id,
      observed_at: tweet.created_at,
      obs_type: obsType,
      raw_text: tweet.text,
      text_length: tweet.text.length,
      language: tweet.lang ?? 'und',
      likes: metrics?.like_count ?? 0,
      reposts: metrics?.retweet_count ?? 0,
      replies: metrics?.reply_count ?? 0,
      quotes: metrics?.quote_count ?? 0,
      views: metrics?.impression_count ?? 0,
      hashtags: (tweet.entities?.hashtags ?? []).map((h) => h.tag),
      urls: (tweet.entities?.urls ?? []).map((u) => u.expanded_url),
      media_urls: mediaUrls,
      media_count: mediaUrls.length,
      has_url: (tweet.entities?.urls ?? []).length > 0,
      has_media: mediaUrls.length > 0,
      source_app: tweet.source ?? 'unknown',
      conversation_id: tweet.conversation_id ?? tweet.id,
      reply_to_id: this.findReferencedId(tweet, 'replied_to'),
      repost_of_id:
        this.findReferencedId(tweet, 'retweeted') ?? this.findReferencedId(tweet, 'quoted'),
      cascade_depth: obsType === 'reply' ? 1 : 0,
      possibly_sensitive: tweet.possibly_sensitive ?? false,
      account_creation_date: author.created_at,
      followers: author.public_metrics?.followers_count ?? 0,
      following: author.public_metrics?.following_count ?? 0,
    };
  }

  private resolveObsType(tweet: XApiTweet): 'post' | 'reply' | 'repost' | 'quote' {
    const refs = tweet.referenced_tweets ?? [];
    if (refs.some((r) => r.type === 'retweeted')) return 'repost';
    if (refs.some((r) => r.type === 'quoted')) return 'quote';
    if (refs.some((r) => r.type === 'replied_to') || tweet.in_reply_to_user_id) return 'reply';
    return 'post';
  }

  private findReferencedId(tweet: XApiTweet, type: string): string | undefined {
    return tweet.referenced_tweets?.find((r) => r.type === type)?.id;
  }

  private resolveMediaUrls(mediaKeys: string[], includes?: XApiIncludes): string[] {
    if (!includes?.media || mediaKeys.length === 0) return [];
    return mediaKeys
      .map((key) => includes.media!.find((m) => m.media_key === key))
      .filter(Boolean)
      .map((m) => m!.url ?? m!.preview_image_url ?? '')
      .filter((url) => url.length > 0);
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd apps/api && npx vitest run test/unit/tweet-sync/tweet-transformer.spec.ts`
Expected: All 5 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/app/modules/tweet-sync/tweet-transformer.ts apps/api/test/unit/tweet-sync/tweet-transformer.spec.ts
git commit -m "feat(tweet-sync): add TweetTransformer — X API v2 tweet to RawObservation"
```

---

## Task 3: Tweet Fetcher

**Files:**

- Create: `apps/api/src/app/modules/tweet-sync/tweet-fetcher.ts`
- Create: `apps/api/test/unit/tweet-sync/tweet-fetcher.spec.ts`

- [ ] **Step 1: Write the failing test**

Create `apps/api/test/unit/tweet-sync/tweet-fetcher.spec.ts`:

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@nestjs/common', () => ({
  Injectable: () => (target: any) => target,
  Logger: vi.fn().mockImplementation(() => ({ error: vi.fn(), warn: vi.fn(), debug: vi.fn() })),
}));

const { TweetFetcher } = await import('../../../src/app/modules/tweet-sync/tweet-fetcher');

describe('TweetFetcher', () => {
  let fetcher: InstanceType<typeof TweetFetcher>;

  beforeEach(() => {
    fetcher = new TweetFetcher();
    global.fetch = vi.fn();
  });

  it('builds correct URL for initial fetch with start_time', async () => {
    const mockResponse = {
      ok: true,
      headers: new Map([['x-rate-limit-remaining', '100']]),
      json: async () => ({ data: [], meta: {} }),
    };
    (global.fetch as any).mockResolvedValue(mockResponse);

    await fetcher.fetchTweets('user123', 'token-abc', { startTime: '2026-05-13T00:00:00Z' });

    const calledUrl = (global.fetch as any).mock.calls[0][0] as string;
    expect(calledUrl).toContain('/2/users/user123/tweets');
    expect(calledUrl).toContain('start_time=2026-05-13T00%3A00%3A00Z');
    expect(calledUrl).toContain('max_results=100');
    expect(calledUrl).toContain('tweet.fields=');
  });

  it('passes since_id for forward sync', async () => {
    const mockResponse = {
      ok: true,
      headers: new Map([['x-rate-limit-remaining', '100']]),
      json: async () => ({ data: [], meta: {} }),
    };
    (global.fetch as any).mockResolvedValue(mockResponse);

    await fetcher.fetchTweets('user123', 'token-abc', { sinceId: '999' });

    const calledUrl = (global.fetch as any).mock.calls[0][0] as string;
    expect(calledUrl).toContain('since_id=999');
  });

  it('passes until_id for backfill', async () => {
    const mockResponse = {
      ok: true,
      headers: new Map([['x-rate-limit-remaining', '100']]),
      json: async () => ({ data: [], meta: {} }),
    };
    (global.fetch as any).mockResolvedValue(mockResponse);

    await fetcher.fetchTweets('user123', 'token-abc', { untilId: '500' });

    const calledUrl = (global.fetch as any).mock.calls[0][0] as string;
    expect(calledUrl).toContain('until_id=500');
  });

  it('returns rate_limited status on 429', async () => {
    const mockResponse = {
      ok: false,
      status: 429,
      headers: new Map([['x-rate-limit-reset', '1716249600']]),
      text: async () => 'Rate limited',
    };
    (global.fetch as any).mockResolvedValue(mockResponse);

    const result = await fetcher.fetchTweets('user123', 'token-abc', {});
    expect(result.status).toBe('rate_limited');
    expect(result.tweets).toEqual([]);
  });

  it('returns token_expired status on 401', async () => {
    const mockResponse = {
      ok: false,
      status: 401,
      headers: new Map(),
      text: async () => 'Unauthorized',
    };
    (global.fetch as any).mockResolvedValue(mockResponse);

    const result = await fetcher.fetchTweets('user123', 'token-abc', {});
    expect(result.status).toBe('token_expired');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd apps/api && npx vitest run test/unit/tweet-sync/tweet-fetcher.spec.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement TweetFetcher**

Create `apps/api/src/app/modules/tweet-sync/tweet-fetcher.ts`:

```typescript
import { Injectable, Logger } from '@nestjs/common';
import type { XApiTweet, XApiUser, XApiIncludes } from './tweet-transformer';

const X_API_BASE = 'https://api.twitter.com';
const TWEET_FIELDS =
  'created_at,public_metrics,conversation_id,in_reply_to_user_id,referenced_tweets,source,lang,possibly_sensitive,entities,attachments';
const EXPANSIONS = 'referenced_tweets.id,referenced_tweets.id.author_id,attachments.media_keys';
const USER_FIELDS = 'id,username,created_at,public_metrics';
const MEDIA_FIELDS = 'media_key,url,preview_image_url,type';

export interface FetchOptions {
  startTime?: string;
  sinceId?: string;
  untilId?: string;
  paginationToken?: string;
}

export type FetchStatus = 'ok' | 'rate_limited' | 'token_expired' | 'error' | 'no_data';

export interface FetchResult {
  status: FetchStatus;
  tweets: XApiTweet[];
  includes?: XApiIncludes;
  authors: Map<string, XApiUser>;
  nextToken?: string;
  newestId?: string;
  oldestId?: string;
}

@Injectable()
export class TweetFetcher {
  private readonly logger = new Logger(TweetFetcher.name);

  async fetchTweets(
    xUserId: string,
    accessToken: string,
    options: FetchOptions
  ): Promise<FetchResult> {
    const url = this.buildUrl(xUserId, options);

    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (res.status === 429) {
      this.logger.warn(`Rate limited for user ${xUserId}`);
      return { status: 'rate_limited', tweets: [], authors: new Map() };
    }

    if (res.status === 401) {
      return { status: 'token_expired', tweets: [], authors: new Map() };
    }

    if (!res.ok) {
      const body = await res.text();
      this.logger.error(`X API error ${res.status} for user ${xUserId}: ${body}`);
      return { status: 'error', tweets: [], authors: new Map() };
    }

    const json = (await res.json()) as {
      data?: XApiTweet[];
      includes?: XApiIncludes;
      meta?: { next_token?: string; newest_id?: string; oldest_id?: string; result_count?: number };
    };

    if (!json.data || json.data.length === 0) {
      return { status: 'no_data', tweets: [], authors: new Map() };
    }

    const authors = new Map<string, XApiUser>();
    if (json.includes?.users) {
      for (const user of json.includes.users) {
        authors.set(user.id, user);
      }
    }

    return {
      status: 'ok',
      tweets: json.data,
      includes: json.includes,
      authors,
      nextToken: json.meta?.next_token,
      newestId: json.meta?.newest_id,
      oldestId: json.meta?.oldest_id,
    };
  }

  async refreshToken(
    refreshToken: string,
    clientId: string,
    clientSecret: string
  ): Promise<{ access_token: string; refresh_token: string; expires_at: number } | null> {
    const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');

    const res = await fetch('https://api.twitter.com/2/oauth2/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: `Basic ${credentials}`,
      },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
      }).toString(),
    });

    if (!res.ok) {
      this.logger.error(`Token refresh failed: ${res.status}`);
      return null;
    }

    const data = (await res.json()) as {
      access_token: string;
      refresh_token: string;
      expires_in: number;
    };
    return {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: Date.now() + data.expires_in * 1000,
    };
  }

  private buildUrl(xUserId: string, options: FetchOptions): string {
    const params = new URLSearchParams({
      max_results: '100',
      'tweet.fields': TWEET_FIELDS,
      expansions: EXPANSIONS,
      'user.fields': USER_FIELDS,
      'media.fields': MEDIA_FIELDS,
    });

    if (options.startTime) params.set('start_time', options.startTime);
    if (options.sinceId) params.set('since_id', options.sinceId);
    if (options.untilId) params.set('until_id', options.untilId);
    if (options.paginationToken) params.set('pagination_token', options.paginationToken);

    return `${X_API_BASE}/2/users/${xUserId}/tweets?${params.toString()}`;
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd apps/api && npx vitest run test/unit/tweet-sync/tweet-fetcher.spec.ts`
Expected: All 5 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/app/modules/tweet-sync/tweet-fetcher.ts apps/api/test/unit/tweet-sync/tweet-fetcher.spec.ts
git commit -m "feat(tweet-sync): add TweetFetcher — X API v2 client with pagination and rate limits"
```

---

## Task 4: XAuthRepository — Sync State Methods

**Files:**

- Modify: `apps/api/src/app/modules/x-auth/x-auth.repository.ts`

- [ ] **Step 1: Add sync state methods**

Add these methods to `XAuthRepository`:

```typescript
  async findTier2PlusUsers(): Promise<CommunityUser[]> {
    return this.db
      .select()
      .from(communityUsers)
      .where(
        and(
          gte(communityUsers.collector_tier, 2),
          isNull(communityUsers.tweet_sync_error),
          isNotNull(communityUsers.x_tokens_encrypted),
        )
      );
  }

  async updateSyncState(
    id: string,
    state: {
      tweet_sync_cursor?: string | null;
      tweet_backfill_cursor?: string | null;
      tweet_backfill_complete?: boolean;
      tweet_last_synced_at?: Date;
      tweet_sync_error?: string | null;
      x_tokens_encrypted?: string;
    },
  ): Promise<void> {
    await this.db
      .update(communityUsers)
      .set({ ...state, updated_at: new Date() })
      .where(eq(communityUsers.id, id));
    await this.invalidate(`id:${id}`);
  }
```

Add these imports at the top:

```typescript
import { eq, and, gte, isNull, isNotNull } from 'drizzle-orm';
```

- [ ] **Step 2: Commit**

```bash
git add apps/api/src/app/modules/x-auth/x-auth.repository.ts
git commit -m "feat(x-auth): add sync state methods to XAuthRepository"
```

---

## Task 5: Tweet Sync Service (Cron Orchestrator)

**Files:**

- Create: `apps/api/src/app/modules/tweet-sync/tweet-sync.service.ts`

- [ ] **Step 1: Implement the sync service**

Create `apps/api/src/app/modules/tweet-sync/tweet-sync.service.ts`:

```typescript
import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { REDIS_AUTH_CONNECTION } from '../../../../../../infrastructure/database/tokens';
import { XAuthRepository, CommunityUser } from '../x-auth/x-auth.repository';
import { XAuthService } from '../x-auth/x-auth.service';
import { TweetFetcher, FetchResult } from './tweet-fetcher';
import { TweetTransformer, RawObservation } from './tweet-transformer';
import { ObservationIngestion } from '../observation/observation.ingestion';

const LOCK_KEY = 'tweet-sync:running';
const LOCK_TTL_SECONDS = 25 * 60; // 25 minutes
const USER_DELAY_MS = 500;

@Injectable()
export class TweetSyncService {
  private readonly logger = new Logger(TweetSyncService.name);
  private readonly clientId: string;
  private readonly clientSecret: string;

  constructor(
    private readonly config: ConfigService,
    private readonly repo: XAuthRepository,
    private readonly xAuthService: XAuthService,
    private readonly fetcher: TweetFetcher,
    private readonly transformer: TweetTransformer,
    private readonly ingestion: ObservationIngestion,
    @Inject(REDIS_AUTH_CONNECTION) private readonly redis: Redis
  ) {
    this.clientId = this.config.get<string>('X_CLIENT_ID')!;
    this.clientSecret = this.config.get<string>('X_CLIENT_SECRET')!;
  }

  @Cron('*/30 * * * *')
  async cronSync(): Promise<void> {
    const acquired = await this.redis.set(LOCK_KEY, '1', 'EX', LOCK_TTL_SECONDS, 'NX');
    if (!acquired) {
      this.logger.debug('Tweet sync already running, skipping');
      return;
    }

    try {
      const users = await this.repo.findTier2PlusUsers();
      this.logger.log(`Tweet sync starting for ${users.length} users`);

      for (const user of users) {
        try {
          await this.syncUser(user);
        } catch (err) {
          this.logger.error(`Tweet sync failed for user ${user.id}: ${err}`);
        }
        await this.delay(USER_DELAY_MS);
      }
    } finally {
      await this.redis.del(LOCK_KEY);
    }
  }

  async initialSync(userId: string): Promise<void> {
    const user = await this.repo.findById(userId);
    if (!user) return;

    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const tokens = this.xAuthService.decryptTokens(user.x_tokens_encrypted);

    const result = await this.fetcher.fetchTweets(user.x_user_id, tokens.access_token, {
      startTime: sevenDaysAgo,
    });

    if (result.status === 'token_expired') {
      const refreshed = await this.handleTokenRefresh(user, tokens.refresh_token);
      if (!refreshed) return;
      const retryResult = await this.fetcher.fetchTweets(user.x_user_id, refreshed, {
        startTime: sevenDaysAgo,
      });
      await this.processResult(retryResult, user);
      return;
    }

    await this.processResult(result, user);
  }

  private async syncUser(user: CommunityUser): Promise<void> {
    const tokens = this.xAuthService.decryptTokens(user.x_tokens_encrypted);
    let accessToken = tokens.access_token;

    // Forward sync — new tweets since last cursor
    const forwardResult = await this.fetcher.fetchTweets(user.x_user_id, accessToken, {
      sinceId: user.tweet_sync_cursor ?? undefined,
    });

    if (forwardResult.status === 'token_expired') {
      const refreshed = await this.handleTokenRefresh(user, tokens.refresh_token);
      if (!refreshed) return;
      accessToken = refreshed;
      const retryResult = await this.fetcher.fetchTweets(user.x_user_id, accessToken, {
        sinceId: user.tweet_sync_cursor ?? undefined,
      });
      await this.processResult(retryResult, user);
    } else if (forwardResult.status === 'rate_limited') {
      return; // Skip, retry next cycle
    } else {
      await this.processResult(forwardResult, user);
    }

    // Backfill — one page of older tweets
    if (!user.tweet_backfill_complete) {
      const backfillResult = await this.fetcher.fetchTweets(user.x_user_id, accessToken, {
        untilId: user.tweet_backfill_cursor ?? undefined,
      });

      if (backfillResult.status === 'ok' && backfillResult.tweets.length > 0) {
        await this.processObservations(backfillResult, user);
        await this.repo.updateSyncState(user.id, {
          tweet_backfill_cursor: backfillResult.oldestId ?? null,
        });
      } else if (backfillResult.status === 'no_data') {
        await this.repo.updateSyncState(user.id, {
          tweet_backfill_complete: true,
        });
      }
    }
  }

  private async processResult(result: FetchResult, user: CommunityUser): Promise<void> {
    if (result.status !== 'ok' || result.tweets.length === 0) return;

    await this.processObservations(result, user);

    await this.repo.updateSyncState(user.id, {
      tweet_sync_cursor: result.newestId ?? user.tweet_sync_cursor,
      tweet_last_synced_at: new Date(),
    });
  }

  private async processObservations(result: FetchResult, user: CommunityUser): Promise<void> {
    const defaultAuthor = {
      id: user.x_user_id,
      username: user.x_handle,
      created_at: user.x_account_created_at?.toISOString(),
      public_metrics: {
        followers_count: user.x_followers_count ?? 0,
        following_count: user.x_following_count ?? 0,
      },
    };

    for (const tweet of result.tweets) {
      const author = result.authors.get(tweet.author_id) ?? defaultAuthor;
      const observation = this.transformer.transform(tweet, author, result.includes);

      try {
        await this.ingestion.processItem(
          observation as any,
          { collector_id: user.id, trust_tier: 'community' } as any,
          '0.0.0-server',
          0,
          3 // Tier 3 equivalent — full data
        );
      } catch (err) {
        this.logger.warn(`Failed to process tweet ${tweet.id}: ${err}`);
      }
    }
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
      await this.repo.updateSyncState(user.id, { tweet_sync_error: 'token_revoked' });
      this.logger.warn(`Token revoked for user ${user.id}`);
      return null;
    }

    const encrypted = this.xAuthService.encryptTokens(newTokens);
    await this.repo.updateSyncState(user.id, { x_tokens_encrypted: encrypted });
    return newTokens.access_token;
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/api/src/app/modules/tweet-sync/tweet-sync.service.ts
git commit -m "feat(tweet-sync): add TweetSyncService — cron orchestrator with forward sync, backfill, token refresh"
```

---

## Task 6: Module Registration + Integration

**Files:**

- Create: `apps/api/src/app/modules/tweet-sync/tweet-sync.module.ts`
- Modify: `apps/api/src/app.module.ts`
- Modify: `apps/api/src/app/modules/x-auth/x-auth.service.ts`

- [ ] **Step 1: Create TweetSyncModule**

Create `apps/api/src/app/modules/tweet-sync/tweet-sync.module.ts`:

```typescript
import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { XAuthModule } from '../x-auth/x-auth.module';
import { ObservationModule } from '../observation/observation.module';
import { TweetSyncService } from './tweet-sync.service';
import { TweetFetcher } from './tweet-fetcher';
import { TweetTransformer } from './tweet-transformer';

@Module({
  imports: [ScheduleModule.forRoot(), XAuthModule, ObservationModule],
  providers: [TweetSyncService, TweetFetcher, TweetTransformer],
  exports: [TweetSyncService],
})
export class TweetSyncModule {}
```

- [ ] **Step 2: Register in AppModule**

In `apps/api/src/app.module.ts`, add import:

```typescript
import { TweetSyncModule } from './app/modules/tweet-sync/tweet-sync.module';
```

Add `TweetSyncModule` to the `imports` array after `XAuthModule`.

- [ ] **Step 3: Trigger initial sync from OAuth callback**

In `apps/api/src/app/modules/x-auth/x-auth.service.ts`, the `handleCallback` method needs to fire initial sync after user creation. But `XAuthService` shouldn't depend on `TweetSyncService` (circular dependency). Instead, emit an event.

Add at the end of `handleCallback()`, just before the `return` statement:

```typescript
// Emit event for tweet sync (handled by TweetSyncService if available)
// Using setTimeout to fire-and-forget after the response
const userId = user.id;
setTimeout(async () => {
  try {
    const { TweetSyncService } = await import('../tweet-sync/tweet-sync.service');
    // Dynamic import avoids circular dependency — resolved at runtime by NestJS container
  } catch {
    /* tweet-sync module not loaded yet, skip */
  }
}, 0);
```

Actually, a cleaner approach: have `TweetSyncService` listen for a Redis pub/sub event, or simply expose the `initialSync` as an API endpoint that the OAuth callback triggers via HTTP. The simplest approach: **add an endpoint to trigger initial sync**.

Add to `XAuthController` after the `callback` method:

Actually, the simplest is to just call it from the `XAuthModule` by importing `TweetSyncModule` into `XAuthModule` and injecting `TweetSyncService`. But this creates a circular dep since `TweetSyncModule` imports `XAuthModule`.

**Cleanest solution**: Use a NestJS `EventEmitter2` event. But that's a new dependency.

**Simplest solution**: Call `initialSync` from the controller after the callback redirect. The controller already has the user ID. Add the sync service as an optional injection:

In `x-auth.controller.ts`, after the `callback` method's redirect, we can't do anything (response already sent). Instead, trigger it from a separate endpoint called by the dashboard callback page.

**Actually the simplest**: Just let the first cron cycle (within 30 minutes) handle it. The user's initial visit to `/personal` will show "Syncing your tweets..." and within 30 minutes they'll have data. Not instant, but simple and no circular deps.

For now, skip the initial sync trigger. The cron handles it. We can optimize later with an event emitter.

- [ ] **Step 4: Commit**

```bash
git add apps/api/src/app/modules/tweet-sync/tweet-sync.module.ts apps/api/src/app.module.ts
git commit -m "feat(tweet-sync): register TweetSyncModule with cron scheduling"
```

---

## Task 7: Export ObservationIngestion from ObservationModule

**Files:**

- Modify: `apps/api/src/app/modules/observation/observation.module.ts`

- [ ] **Step 1: Add ObservationIngestion to exports**

Read the current `observation.module.ts` and add `ObservationIngestion` to the `exports` array so `TweetSyncModule` can import it:

```typescript
exports: [ObservationIngestion],
```

- [ ] **Step 2: Commit**

```bash
git add apps/api/src/app/modules/observation/observation.module.ts
git commit -m "feat(observation): export ObservationIngestion for tweet-sync module"
```

---

## Task 8: Verification

- [ ] **Step 1: Run all new tests**

```bash
cd apps/api && npx vitest run test/unit/tweet-sync/
```

Expected: All tweet-sync tests pass.

- [ ] **Step 2: Restart API and verify cron registers**

```bash
docker compose -f docker-compose.dev.yml up -d --force-recreate api
sleep 15
docker compose -f docker-compose.dev.yml logs api --tail 10
```

Expected: API starts, cron registered, no crash.

- [ ] **Step 3: Verify sync runs for your user**

Set your community user to tier 2:

```sql
UPDATE community_users SET collector_tier = 2 WHERE x_handle = 'idealettuce';
```

Wait for next cron cycle (up to 30 min) or trigger manually, then check:

```sql
SELECT tweet_sync_cursor, tweet_last_synced_at, tweet_sync_error FROM community_users WHERE x_handle = 'idealettuce';
```

Expected: `tweet_last_synced_at` is set, `tweet_sync_error` is null.

- [ ] **Step 4: Commit any fixes**

```bash
git add -A && git commit -m "fix(tweet-sync): address integration issues from verification"
```
