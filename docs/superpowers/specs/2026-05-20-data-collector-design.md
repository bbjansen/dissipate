# Data Collector Service — Design Spec

**Date:** 2026-05-20
**Status:** Draft
**Service:** `services/data-collector`

## Overview

A Playwright-based headless browser service that acts as an automated version of the Dissipate browser extension. It collects real X/Twitter data by intercepting internal GraphQL API responses, pseudonymizes all identifiers using the same HMAC-SHA256 scheme as the extension, and submits observation batches through the existing ingestion pipeline.

From the API's perspective, this service is indistinguishable from a browser extension collector.

## Goals

- Collect real X/Twitter data at scale for platform bootstrapping
- Exercise the full ingestion pipeline: API → dedup → RabbitMQ → cognitive enrichment → campaign detection → graph features
- Support on-demand, continuous, and scheduled collection modes
- Maintain the same privacy model as the browser extension (HMAC-SHA256 pseudonymization, dp_epsilon invariant)

## Architecture

### Approach

Playwright Network Interceptor — drive a real authenticated browser session and intercept X's internal GraphQL/REST responses via `page.on('response')`. No DOM scraping. The intercepted responses contain full structured tweet objects as JSON.

### Why This Approach

- Highest data fidelity — gets every field including views, bookmarks, conversation threading
- Minimal breakage surface — reading structured API responses, not parsing CSS selectors
- Same anti-detection posture as a real user browsing
- Throughput of 5,000–20,000 tweets/day per session is sufficient for bootstrapping

## Collection Strategies

### Search

- Navigate to `x.com/search?q={query}&src=typed_query&f=live`
- Scroll to collect results, intercept `SearchTimeline` GraphQL responses
- Configurable query list (hashtags, keywords, phrases)
- Supports `f=live` (latest) and `f=top` (top results)

### User Timeline

- Navigate to `x.com/{handle}` for each target account
- Intercept `UserTweets` and `UserTweetsAndReplies` GraphQL responses
- Configurable list of handles to monitor

### Home Feed

- Navigate to `x.com/home` (requires authenticated session)
- Intercept `HomeTimeline` and `HomeLatestTimeline` responses
- Captures the algorithmic and chronological feeds

### Thread Expansion

- When a collected tweet has reply/quote references, queue its thread URL (`x.com/{handle}/status/{id}`)
- Navigate and intercept `TweetDetail` GraphQL response
- Captures full conversation chains with cascade depth

### Scroll Behavior

- Each strategy scrolls the page to trigger pagination
- Configurable `maxScrolls` per page (default: 50)
- Random delays between scrolls (2–5 seconds) to mimic human behavior
- Stops scrolling when no new GraphQL responses arrive for 10 seconds

### Task Queue (Daemon Mode)

Round-robin rotation through strategies:

1. Run N search queries
2. Visit M user timelines
3. Scroll home feed
4. Expand queued threads
5. Repeat

Each task has a cooldown to avoid hitting the same endpoint repeatedly.

## GraphQL Response Parsing

### Endpoint Patterns

| Pattern                                 | Strategy      | Response Key                               |
| --------------------------------------- | ------------- | ------------------------------------------ |
| `/i/api/graphql/*/SearchTimeline`       | Search        | `search_by_raw_query.search_timeline`      |
| `/i/api/graphql/*/UserTweets`           | User Timeline | `user.result.timeline_v2.timeline`         |
| `/i/api/graphql/*/UserTweetsAndReplies` | User Timeline | `user.result.timeline_v2.timeline`         |
| `/i/api/graphql/*/HomeTimeline`         | Home Feed     | `home.home_timeline_urt`                   |
| `/i/api/graphql/*/HomeLatestTimeline`   | Home Feed     | `home.home_timeline_urt`                   |
| `/i/api/graphql/*/TweetDetail`          | Thread        | `threaded_conversation_with_injections_v2` |

### Tweet Object Extraction

All endpoints return data wrapped in timeline "instructions" → "entries" → "content" → "tweet_results" → "result". The parser walks this tree to extract `TweetResult` objects containing:

- `result.legacy` → text, created_at, conversation_id, in_reply_to_status_id_str, favorite_count, retweet_count, reply_count, quote_count, bookmark_count, hashtags[], urls[], media[]
- `result.core.user_results.result.legacy` → screen_name, created_at, followers_count, friends_count
- `result.views.count` → view count (impression metrics)
- `result.quoted_status_result` → quoted tweet (recursive)
- `result.note_tweet` → long-form tweet text (>280 chars)

### Field Mapping to ObservationItemDto

| X GraphQL Field                                   | ObservationItemDto Field   | Transform                     |
| ------------------------------------------------- | -------------------------- | ----------------------------- |
| `rest_id`                                         | `platform_post_id`         | HMAC-SHA256 (lowercase)       |
| `core.user_results.result.rest_id`                | `platform_author_id`       | HMAC-SHA256 (lowercase)       |
| `legacy.full_text` / `note_tweet.text`            | `text_hash`                | SHA-256 (keyless)             |
| `legacy.full_text`                                | `text_excerpt`             | First 280 chars (tier 3 only) |
| `legacy.full_text`                                | `text_length`              | Character count               |
| `legacy.created_at`                               | `observed_at`              | Parse to ISO 8601             |
| `legacy.lang`                                     | `language`                 | Direct                        |
| `legacy.favorite_count`                           | `likes`                    | Direct                        |
| `legacy.retweet_count`                            | `reposts`                  | Direct                        |
| `legacy.reply_count`                              | `replies`                  | Direct                        |
| `legacy.quote_count`                              | `quotes`                   | Direct                        |
| `views.count`                                     | `views`                    | Parse to int                  |
| `legacy.bookmark_count`                           | `bookmarks`                | Direct                        |
| `legacy.entities.hashtags[].text`                 | `hashtags`                 | Array of strings              |
| `legacy.entities.urls[].expanded_url`             | `urls`                     | HMAC-SHA256 each              |
| `legacy.entities.media`                           | `media_count`, `has_media` | Count + boolean               |
| `legacy.entities.media[].media_key`               | `media_keys`               | Array                         |
| `legacy.in_reply_to_status_id_str`                | `reply_to_id`              | HMAC-SHA256 if present        |
| `legacy.conversation_id_str`                      | `conversation_id`          | Direct                        |
| `legacy.possibly_sensitive`                       | `possibly_sensitive`       | Direct                        |
| `core.user_results.result.legacy.created_at`      | `account_creation_date`    | Parse to ISO 8601             |
| `core.user_results.result.legacy.followers_count` | `followers`                | Direct                        |
| `core.user_results.result.legacy.friends_count`   | `following`                | Direct                        |
| Derived from reply/repost/quote                   | `obs_type`                 | post/reply/repost/quote       |
| Reply chain depth                                 | `cascade_depth`            | Computed from thread          |
| `legacy.retweeted_status_result.rest_id`          | `repost_of_id`             | HMAC-SHA256                   |
| `legacy.source`                                   | `source_app`               | Strip HTML tags               |

**Constants:**

- `dp_epsilon`: always `0.5` (matches extension's `DEFAULT_DP_EPSILON`)
- `platform`: always `x_twitter`

## Pseudonymization & API Integration

### Crypto Module

Replicates the extension's exact crypto behavior, ported from Web Crypto API to Node.js `crypto` module:

- **HMAC key** — generated once on first run, persisted to `data/hmac-key.bin`. 256-bit CSPRNG, same as the extension's `crypto.subtle.generateKey()`
- **`hmacHex(data, key)`** — HMAC-SHA256, input lowercased before hashing, output is 64 lowercase hex chars
- **`sha256Hex(data)`** — keyless SHA-256, output is 64 lowercase hex chars

### Collector Identity

- **Dev mode** — use the existing `test-collector-dev-key-hash` from `seed-integration.ts`
- **Production** — register a dedicated collector row with its own `collector_hash`, trust tier, and trust score

The collector hash is stored in `config.yaml`.

### API Upload

Identical to the extension's `uploadToApi()`:

```
POST {apiBaseUrl}/v1/observations/batch
Content-Type: application/json
X-API-Key: {collectorHash}

{
  observations: [ ...mapped ObservationItemDto items ],
  extension_version: "data-collector/0.1.0",
  tier: 3
}
```

- Batch size: 10 observations per request (matching extension)
- Tier 3 by default (includes `text_excerpt` for cognitive enrichment)
- Retry with exponential backoff on 429/5xx

### Deduplication

- In-memory Set of `platform_post_id` hashes for the current session
- Prevents re-submitting the same tweet across multiple strategies
- API's own dedup via `payload_hash` in `events_log` is the second layer

## Anti-Detection & Session Management

### Cookie-Based Auth

- Cookies exported from a real browser session (via devtools or cookie export extension)
- Stored in `data/cookies/{profile-name}.json` — standard Playwright cookie format
- Loaded into browser context on startup via `context.addCookies()`
- No automated login flow

### Multi-Profile Support

- Multiple cookie files = multiple X accounts
- In daemon mode, rotate between profiles on a configurable interval (default: every 30 minutes)
- Each profile gets its own browser context (isolated cookies, storage, fingerprint)
- If a session becomes invalid (401/403 responses detected), mark that profile as stale and log a warning

### Browser Fingerprint Hygiene

- Use `chromium.launch({ channel: 'chrome' })` to use system Chrome (closer to real fingerprint)
- Random viewport sizes within common ranges (1280–1920 width)
- Timezone and locale set to match the cookie's origin session
- No stealth plugins — real cookies and real Chrome binary are the best anti-detection

### Self-Imposed Rate Limiting

| Control                             | Default              | Purpose                                 |
| ----------------------------------- | -------------------- | --------------------------------------- |
| Scroll delay                        | 2–5s random          | Mimics human scroll speed               |
| Page navigation delay               | 5–15s random         | Gap between strategy tasks              |
| Profile rotation                    | 30 min               | Spreads load across accounts            |
| Max scrolls per page                | 50                   | Avoids infinite scroll sessions         |
| Idle timeout                        | 10s no new responses | Detects end of available content        |
| Session duration                    | 2 hours max          | Periodic browser restart to clear state |
| Cooldown between same-strategy runs | 10 min               | Avoids hammering the same endpoint      |

### Health Monitoring

- Track response success/failure rates per profile
- 3 consecutive 429s → back off for 15 minutes
- 403 (suspended/locked) → disable profile permanently, log alert
- Daemon mode writes health status to `data/health.json`

## Configuration

### config.yaml

```yaml
api:
  baseUrl: 'http://localhost:3000'
  collectorHash: 'test-collector-dev-key-hash-64chars-xxxxxxxxxxxxxxxxxxxxxxxxxx'
  tier: 3

profiles:
  - name: 'account-1'
    cookies: 'data/cookies/account-1.json'
  - name: 'account-2'
    cookies: 'data/cookies/account-2.json'

strategies:
  search:
    enabled: true
    queries:
      - '#disinformation'
      - '#propaganda'
      - 'coordinated inauthentic behavior'
      - 'bot network'
    mode: 'live'
    maxScrolls: 50

  userTimeline:
    enabled: true
    handles:
      - 'elonmusk'
      - 'BBCBreaking'
    includeReplies: true
    maxScrolls: 30

  homeFeed:
    enabled: true
    feed: 'latest'
    maxScrolls: 40

  threadExpansion:
    enabled: true
    maxDepth: 10

timing:
  scrollDelayMs: [2000, 5000]
  navigationDelayMs: [5000, 15000]
  profileRotationMin: 30
  sessionMaxMin: 120
  cooldownMin: 10
  idleTimeoutMs: 10000

daemon:
  healthFile: 'data/health.json'
  backoffMin: 15
  maxConsecutive429: 3
```

### Run Modes

```bash
# On-demand: run specific strategies, exit when done
pnpm collector collect --strategies search,userTimeline

# Daemon: continuous rotation, self-healing
pnpm collector daemon

# Scheduled: designed for cron
# crontab: 0 */4 * * * cd /path && pnpm collector collect
pnpm collector collect --strategies search,homeFeed
```

### Docker Integration

Added to `docker-compose.dev.yml`:

```yaml
data-collector:
  build: ./services/data-collector
  depends_on:
    - api
  volumes:
    - ./services/data-collector/data:/app/data
    - ./services/data-collector/config.yaml:/app/config.yaml
  environment:
    - API_BASE_URL=http://api:3000
```

## Project Structure

```
services/data-collector/
├── src/
│   ├── main.ts                    # CLI entry point (collect | daemon)
│   ├── collector.ts               # Orchestrator — manages profiles, strategies, task queue
│   ├── browser/
│   │   ├── session.ts             # Playwright browser context + cookie injection
│   │   └── interceptor.ts         # Response interception + GraphQL pattern matching
│   ├── strategies/
│   │   ├── strategy.ts            # Base strategy interface
│   │   ├── search.strategy.ts     # Search page navigation + scrolling
│   │   ├── timeline.strategy.ts   # User timeline navigation
│   │   ├── feed.strategy.ts       # Home feed navigation
│   │   └── thread.strategy.ts     # Thread expansion navigation
│   ├── parser/
│   │   └── tweet.parser.ts        # GraphQL response → RawObservation extraction
│   ├── pipeline/
│   │   ├── pseudonymizer.ts       # HMAC-SHA256 / SHA-256 hashing (mirrors extension)
│   │   ├── mapper.ts              # RawObservation → ObservationItemDto
│   │   └── uploader.ts            # Batch POST to /v1/observations/batch
│   └── config/
│       └── config.ts              # YAML config loader + validation
├── data/
│   ├── cookies/                   # Cookie JSON files (gitignored)
│   ├── hmac-key.bin               # HMAC key (gitignored)
│   └── health.json                # Daemon health status
├── config.yaml                    # Default config (gitignored, template committed)
├── config.example.yaml            # Template with safe defaults
├── Dockerfile
├── package.json
└── tsconfig.json
```
