# Server-Side Tweet Sync — Design Spec

**Date:** 2026-05-20
**Status:** Draft
**Depends on:** 1a (X SSO Auth) — completed

---

## Context

When community users connect with X (Tier 2 opt-in), we gain access to their tweets via OAuth tokens. This spec covers the server-side tweet sync that:

- Fetches their recent tweets on first login (instant `/personal` dashboard value)
- Runs a background cron every 30 minutes to keep data fresh for ALL Tier 2+ users
- Backfills historical tweets (up to 3,200) over time via checkpoint pagination

This data feeds the same observation pipeline as extension-collected data, powering both the personal dashboard and collective CIB detection.

## Privacy Tier Alignment

| Tier                    | Data source                                | Processing                                  | Route                      |
| ----------------------- | ------------------------------------------ | ------------------------------------------- | -------------------------- |
| Guest                   | None                                       | Browse collective data                      | Public pages               |
| Tier 1 (extension only) | Browser extension, local wa-sqlite         | On-device only, nothing leaves browser      | `/extension`               |
| Tier 2 (X connected)    | Server-side X API fetch using OAuth tokens | Server-processed, feeds collective pipeline | `/personal`                |
| Tier 2 + extension      | Both sources merged                        | Local real-time + server enrichment         | `/extension` + `/personal` |
| Tier 3                  | Extension anonymous contribution           | Aggregated signals via crypto thresholding  | `/personal`                |

Connecting with X IS the Tier 2 consent moment. Users explicitly grant access to their tweets. The cron runs continuously for all Tier 2+ users — this is the value exchange for free platform access.

## Data Flow

### Initial Login (OAuth Callback)

```
X OAuth callback completes
    → User created/updated in community_users
    → Decrypt X tokens
    → Fetch last 7 days of tweets (GET /2/users/:id/tweets?start_time=7d_ago)
    → Convert to RawObservation format
    → Submit to observation pipeline
    → Store forward sync cursor + set tweet_last_synced_at
```

### Cron (Every 30 Minutes)

```
For each community_user WHERE collector_tier >= 2
  AND tweet_sync_error IS NULL
  AND x_tokens_encrypted IS NOT NULL:

    1. Decrypt X tokens
    2. If access token expired → refresh using stored refresh token → re-encrypt + store
    3. Forward sync: fetch new tweets since last cursor
    4. If tweet_backfill_complete = false: fetch one page backwards using backfill cursor
    5. Convert all tweets to RawObservation
    6. Submit to observation pipeline
    7. Update cursors + tweet_last_synced_at
```

### Backfill Strategy

On each cron cycle, if backfill is incomplete, fetch ONE additional page (100 tweets) of older history:

```
Login:           fetch day -7 to now           → personal dashboard live
Cycle 1:         fetch 100 older tweets        → history deepens
Cycle 2:         fetch next 100 older          → more context
...
Cycle ~32:       3,200 tweet limit reached     → tweet_backfill_complete = true
```

Backfill is low-priority — one page per cycle, interleaved with the forward sync.

## Schema Changes

### community_users — New Columns

| Column                    | Type        | Default | Purpose                                              |
| ------------------------- | ----------- | ------- | ---------------------------------------------------- |
| `tweet_sync_cursor`       | text        | null    | X API pagination token for forward sync              |
| `tweet_backfill_cursor`   | text        | null    | Pagination token for walking backwards               |
| `tweet_backfill_complete` | boolean     | false   | True when 3,200 limit or no more tweets              |
| `tweet_last_synced_at`    | timestamptz | null    | Last successful sync                                 |
| `tweet_sync_error`        | text        | null    | Error state (token_revoked, account_not_found, etc.) |

### Migration

```sql
ALTER TABLE community_users ADD COLUMN IF NOT EXISTS tweet_sync_cursor TEXT;
ALTER TABLE community_users ADD COLUMN IF NOT EXISTS tweet_backfill_cursor TEXT;
ALTER TABLE community_users ADD COLUMN IF NOT EXISTS tweet_backfill_complete BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE community_users ADD COLUMN IF NOT EXISTS tweet_last_synced_at TIMESTAMPTZ;
ALTER TABLE community_users ADD COLUMN IF NOT EXISTS tweet_sync_error TEXT;
```

## API Architecture

### New Module: `tweet-sync`

```
apps/api/src/app/modules/tweet-sync/
├── tweet-sync.module.ts
├── tweet-sync.service.ts       — Cron job + sync orchestration
├── tweet-fetcher.ts            — X API client (fetch, paginate, handle rate limits)
└── tweet-transformer.ts        — X API tweet format → RawObservation
```

### TweetSyncService

- `@Cron('*/30 * * * *')` — runs every 30 minutes
- Acquires a Redis lock (`tweet-sync:running`, 25min TTL) to prevent overlapping cycles
- Queries all eligible community users (tier >= 2, no sync error, has tokens)
- Processes users sequentially with 500ms delay between each
- For each user: decrypt tokens, forward sync, backfill, submit to pipeline
- If cycle takes longer than 30 minutes, the next trigger is skipped (Redis lock prevents overlap)

### TweetFetcher

- Calls `GET /2/users/:id/tweets` with parameters:
  - `max_results: 100`
  - `tweet.fields: created_at,public_metrics,conversation_id,in_reply_to_user_id,referenced_tweets,source,lang,possibly_sensitive`
  - `expansions: referenced_tweets.id,referenced_tweets.id.author_id`
  - `user.fields: id,username,created_at,public_metrics`
- Forward sync: uses `since_id` from stored cursor
- Backfill: uses `until_id` from stored cursor, descending
- Initial fetch: uses `start_time` (7 days ago)
- Handles pagination via `next_token`

### TweetTransformer

Converts X API v2 tweet objects to `RawObservation` format matching the extension's output:

```typescript
interface RawObservation {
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
  account_creation_date: string;
  followers: number;
  following: number;
}
```

These observations enter the pipeline pseudonymized with `HMAC_SERVER_KEY` (same as extension Tier 3 uploads), then go through the full enrichment chain: LLM analysis, entity extraction, scoring, campaign correlation.

### Token Refresh

X OAuth 2.0 tokens expire (typically 2 hours). The sync service must handle refresh:

1. Try fetching with current access token
2. If 401: use refresh token to get new access + refresh token pair
3. Encrypt new tokens with AES-256-GCM
4. Update `x_tokens_encrypted` in community_users
5. Retry the fetch with new access token
6. If refresh also fails (token revoked): set `tweet_sync_error = 'token_revoked'`

## Rate Limit Management

- X API: 1,500 tweets per 15 minutes per user token
- Each sync cycle: max 200 tweets per user (100 forward + 100 backfill)
- Read `x-rate-limit-remaining` and `x-rate-limit-reset` headers
- If remaining < 10: skip user, retry next cycle
- If 429 response: skip user, log, retry next cycle
- Sequential user processing prevents thundering herd

## Integration with OAuth Callback

In `XAuthService.handleCallback()`, after user creation:

```typescript
// After upsertByXUserId and JWT issuance:
// Trigger initial tweet sync (7 days) — fire and forget
this.tweetSyncService
  .initialSync(user.id)
  .catch((err) => this.logger.warn(`Initial tweet sync failed for ${user.id}: ${err.message}`));
```

The initial sync runs async — the user doesn't wait for it. By the time they navigate to `/personal`, most or all of the 7-day fetch has completed.

## Error States

| Error                     | Action                                   | Recovery                |
| ------------------------- | ---------------------------------------- | ----------------------- |
| Access token expired      | Refresh token flow                       | Automatic               |
| Refresh token revoked     | `tweet_sync_error = 'token_revoked'`     | User must re-auth via X |
| Account suspended/deleted | `tweet_sync_error = 'account_not_found'` | Manual                  |
| Rate limited (429)        | Skip this cycle                          | Automatic next cycle    |
| X API 5xx                 | Skip all users this cycle                | Automatic next cycle    |
| Network error             | Skip, increment retry counter            | Automatic               |
| Decryption failure        | `tweet_sync_error = 'decryption_failed'` | Manual investigation    |

When `tweet_sync_error` is set, the `/personal` page shows the error state with a "Reconnect with X" button that re-triggers OAuth to get fresh tokens.

## Out of Scope

- `/extension` page (Tier 1 local dashboard) — separate spec
- Tweet content analysis (LLM enrichment) — existing pipeline handles this
- Personal dashboard UI for `/personal` — existing page, just needs data
- Follower/following graph sync — future enhancement
- Likes/bookmarks sync — future enhancement
