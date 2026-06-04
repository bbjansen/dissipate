# Shield + Push Notification Infrastructure — Design Spec

**Date:** 2026-05-20
**Status:** Draft
**Phase:** 1 of 2 (Phase 2: Radar — narrative tracking, coordination spikes)

## Overview

Shield is a personal protection system that warns authenticated users when accounts in their social graph are flagged as suspicious, coordinated, or part of a detected campaign. It delivers alerts via Web Push (dashboard browser notifications) and chrome.notifications (extension native OS notifications), with in-page overlays on X for contextual warnings.

This spec covers:

1. Push notification infrastructure (VAPID, subscriptions, delivery)
2. Shield worker (alert matching against user social graphs)
3. Graph sync (follower/following crawl via the data collector)
4. Extension notification integration (chrome.notifications + in-page overlays)

## Goals

- Alert users in real-time when accounts they interact with are flagged
- Proactively scan authenticated users' follower/following graphs for threats
- Deliver via Web Push (dashboard) and chrome.notifications (extension)
- Overlay contextual warnings on flagged accounts within X
- Gate expensive graph crawls by tier while providing collective intelligence benefits to all users

## Architecture

### New Components

| Component                    | Type                           | Purpose                                                              |
| ---------------------------- | ------------------------------ | -------------------------------------------------------------------- |
| `services/shield`            | Python worker                  | Consumes alerts, matches against user graphs, produces push messages |
| `services/push-notification` | Python worker                  | Consumes push messages, delivers via Web Push API + extension relay  |
| Graph Sync Dispatcher        | Module in API                  | Queues and prioritizes graph crawl jobs                              |
| Graph Sync Strategy          | New strategy in data collector | Crawls follower/following lists for authenticated users              |

### New Infrastructure

| Resource             | Type                    | Purpose                                      |
| -------------------- | ----------------------- | -------------------------------------------- |
| `q.push.deliver`     | RabbitMQ queue          | Push notification delivery queue             |
| `q.graph.sync`       | RabbitMQ priority queue | Graph crawl job queue                        |
| `user_subscriptions` | Postgres table          | Web Push endpoints, notification preferences |
| `user_graph`         | Postgres table          | Follower/following relationships per user    |
| VAPID key pair       | Environment variable    | Web Push authentication                      |

### Data Flow

```
Trigger Sources (existing)
├── ML Ensemble (score_update)
├── Campaign Detection (campaign_alert)
└── Graph Features (edge alerts)
        │
        ▼
  alerts.trigger exchange (existing)
        │
        ▼
  q.alert.push (existing)
        │
        ▼
  Shield Worker (new)
  ├── Lookup: which users have this entity in their graph?
  │   └── SELECT user_id FROM user_graph WHERE target_author_id = {entity_id}
  ├── For each matched user:
  │   ├── Check notification preferences (category enabled? severity threshold?)
  │   ├── Dedup: same alert to same user in last 15 min?
  │   └── Publish to q.push.deliver
  │
        ▼
  q.push.deliver (new)
        │
        ▼
  Push Notification Service (new)
  ├── Web Push API → Dashboard Service Worker → browser notification
  └── Extension relay → WebSocket Gateway → extension WS → chrome.notifications
```

## Shield Worker

### Alert Matching

For each incoming alert from `q.alert.push`:

| Alert Type                           | Match Against                                             | Alert Template                                                   |
| ------------------------------------ | --------------------------------------------------------- | ---------------------------------------------------------------- |
| `score_update` (account flagged)     | `user_graph.target_author_id`                             | "An account you follow was flagged — automation: {score}"        |
| `campaign_alert` (campaign detected) | Campaign member IDs cross-referenced against `user_graph` | "{N} accounts you follow are part of a detected campaign"        |
| New follower flagged                 | `user_graph` entries with `relationship = 'followed_by'`  | "A suspicious account just followed you — coordination: {score}" |

### Shield Alert Types

| Alert Type Enum                 | Description                                       | Min Severity |
| ------------------------------- | ------------------------------------------------- | ------------ |
| `shield_bot_follower`           | A follower/following is flagged as automated      | medium       |
| `shield_campaign_exposure`      | Accounts in user's graph are in a campaign        | high         |
| `shield_suspicious_interaction` | An account the user interacted with is flagged    | medium       |
| `shield_new_threat_follower`    | A newly discovered follower is already flagged    | high         |
| `shield_graph_scan_complete`    | Periodic graph scan finished, summary of findings | low          |

### Output Message Schema

```json
{
  "user_id": "uuid",
  "alert_type": "shield_bot_follower",
  "severity": "high",
  "title": "Suspicious account in your network",
  "body": "An account you follow was flagged as coordinated (score: 0.82)",
  "entity_id": "platform_author_id_hash",
  "entity_type": "account",
  "action_url": "/accounts?id=abc123",
  "channels": ["web_push", "extension"],
  "metadata": {
    "scores": { "automation": 0.45, "coordination": 0.82 },
    "relationship": "follows",
    "campaign_id": null
  },
  "created_at": "ISO 8601"
}
```

### Deduplication

- Key: `(user_id, alert_type, entity_id)`
- Window: 15 minutes
- Stored in Redis with TTL
- Prevents notification spam when the same account triggers multiple alerts in rapid succession

## Push Notification Service

### Web Push (Dashboard)

- VAPID key pair: generated once, `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` in environment
- Dashboard registers a Service Worker on first visit
- Service Worker calls `PushManager.subscribe()` with the VAPID public key
- Subscription (endpoint URL + keys) sent to API: `POST /v1/notifications/subscribe`
- Stored in `user_subscriptions` table
- On delivery: construct Web Push payload, sign with VAPID private key, POST to push endpoint
- Handle 410 Gone: remove stale subscription
- Handle 429: backoff and retry

### Extension Relay (chrome.notifications)

- Extension maintains a WebSocket connection to the gateway (authenticated via collector hash or user JWT)
- Push service publishes extension-targeted messages to `push.extension` routing key on the existing `alerts.trigger` exchange
- WebSocket gateway relays to the extension's socket connection
- Extension service worker receives the message and calls `chrome.notifications.create()`
- Notification click opens the dashboard to the relevant page (`action_url`)

### In-Page Overlay (Extension Content Script)

Separate from push — runs in the content script on X:

- Extension periodically syncs a local cache of flagged account IDs from the API: `GET /v1/shield/flagged-accounts`
- Content script watches DOM mutations on X (same `MutationObserver` as the observation collector)
- When a flagged account appears in the feed or profile, inject visual indicators:
  - **Feed**: red/amber ring around avatar, small warning icon
  - **Profile page**: banner at top: "Shield Alert: This account is flagged — automation: 0.91"
  - **Tooltip on hover**: summary of why the account is flagged
- Severity determines visual treatment:
  - Critical/High: red border + icon, always visible
  - Medium: amber border, visible on hover
  - Low: subtle indicator on hover only

### Delivery Matrix

| Severity | Web Push (Dashboard)   | Extension Notification | In-Page Overlay         |
| -------- | ---------------------- | ---------------------- | ----------------------- |
| Critical | Immediate              | Immediate + sound      | Always shown (red)      |
| High     | Immediate              | Immediate              | Always shown (red)      |
| Medium   | Batched (5 min digest) | Silent                 | Shown on hover (amber)  |
| Low      | Dashboard inbox only   | None                   | Shown on hover (subtle) |

## Graph Sync

### Collection Flow

1. User authenticates via X SSO → API has their X handle
2. API publishes `graph_sync_requested` to `q.graph.sync` with priority based on tier
3. Graph Sync Dispatcher (API module) tracks pending/in-progress syncs in Redis
4. Data collector picks up the job:
   - Navigates to `x.com/{handle}/followers` — intercepts `FollowersTimeline` GraphQL
   - Navigates to `x.com/{handle}/following` — intercepts `FollowingTimeline` GraphQL
   - Scrolls through lists, extracts account rest_ids
5. Stores relationships in `user_graph` table (HMAC-hashed author IDs)
6. Cross-references new entries against `accounts` table
7. Any flagged accounts → immediate Shield alert

### Tier Structure

| Tier                         | Shield Alerts                                                                 | Graph Sync                                        | One-Hop                                    | Refresh   |
| ---------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------- | ------------------------------------------ | --------- |
| Free (no auth)               | None — browse-only dashboard                                                  | None                                              | None                                       | N/A       |
| Tier 1 (X SSO, no extension) | Passive only — alerts if a flagged account appears in publicly collected data | None                                              | None                                       | N/A       |
| Tier 2 (X SSO + extension)   | Passive + extension-reported interactions                                     | Followers + following crawl (queued, best-effort) | Flagged accounts only (collective benefit) | Monthly   |
| Tier 3 (active contributor)  | Full Shield — all alert types                                                 | Priority queue — followers + following            | Auto-expand flagged                        | Weekly    |
| Token purchase               | Full Shield + one-hop                                                         | Immediate priority — full one-hop crawl           | All accounts                               | On-demand |

### Collective Intelligence (Free Benefit)

Even without a personal graph crawl:

- Every observation collected by any user feeds the accounts/edges/campaigns tables
- If a flagged account appears in publicly collected data, any authenticated user who follows that account gets alerted (matched via X SSO handle → known follower relationship from other users' crawls)
- The extension passively reports which accounts appear in the user's feed — Shield matches those against flagged accounts at zero crawler cost
- One-hop expansion triggers automatically for accounts already flagged in the system — benefits all users

### Queue Architecture

```
API: POST /v1/shield/graph-sync
    → q.graph.sync (priority queue)
        priority 0: token purchases (immediate, preempts regular collection)
        priority 1: tier 3 (weekly refresh)
        priority 2: tier 2 (monthly, best-effort)
    → Graph Sync Dispatcher
        → assigns to least-busy collector profile (tracked in Redis)
        → enforces per-user rate limits (1 sync per 24h)
        → caps one-hop expansion at top 100 most suspicious accounts
```

### Capacity Planning

| Resource                     | Current                       | Scalable to            |
| ---------------------------- | ----------------------------- | ---------------------- |
| Collector profiles           | 3                             | ~10 (more X accounts)  |
| Concurrent browsers          | 3                             | ~10                    |
| Avg graph sync time          | 5-10 min per user             | -                      |
| Throughput                   | ~18-36 syncs/day (3 profiles) | ~100/day (10 profiles) |
| Max users at tier 3 (weekly) | ~100-250                      | ~700                   |

## Database Schema

### `user_subscriptions`

```sql
id                UUID PRIMARY KEY DEFAULT gen_random_uuid()
user_id           UUID NOT NULL REFERENCES users(user_id)
endpoint          TEXT NOT NULL              -- Web Push endpoint URL
p256dh            TEXT NOT NULL              -- client public key
auth              TEXT NOT NULL              -- client auth secret
channel           TEXT NOT NULL DEFAULT 'web_push'  -- 'web_push' | 'extension'
-- Notification preferences
categories        JSONB NOT NULL DEFAULT '{}'::jsonb
  -- { "shield_bot_follower": { "enabled": true, "min_severity": "medium" }, ... }
severity_floor    TEXT NOT NULL DEFAULT 'medium'  -- global minimum
digest_enabled    BOOLEAN NOT NULL DEFAULT true
digest_interval   INTEGER NOT NULL DEFAULT 300  -- seconds (5 min)
-- Metadata
created_at        TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
updated_at        TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
expires_at        TIMESTAMP WITH TIME ZONE      -- subscription TTL
```

### `user_graph`

```sql
id                UUID PRIMARY KEY DEFAULT gen_random_uuid()
user_id           UUID NOT NULL REFERENCES users(user_id)
platform          platform_type NOT NULL
target_author_id  TEXT NOT NULL              -- HMAC-hashed author ID
relationship      TEXT NOT NULL              -- 'follows' | 'followed_by' | 'interaction'
discovered_at     TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
hop_depth         SMALLINT NOT NULL DEFAULT 0  -- 0 = direct, 1 = one-hop
source            TEXT NOT NULL DEFAULT 'graph_sync'  -- 'graph_sync' | 'extension' | 'passive'
```

**Indexes:**

- `(user_id, target_author_id)` — Shield lookup: "does this user have this account in their graph?"
- `(target_author_id)` — reverse lookup: "which users have this flagged account?"
- `(user_id, relationship)` — filtered queries per relationship type

### `push_notification_log`

```sql
id                UUID PRIMARY KEY DEFAULT gen_random_uuid()
user_id           UUID NOT NULL
alert_type        TEXT NOT NULL
entity_id         TEXT
severity          TEXT NOT NULL
channel           TEXT NOT NULL              -- 'web_push' | 'extension'
status            TEXT NOT NULL DEFAULT 'pending'  -- 'pending' | 'delivered' | 'failed' | 'clicked'
delivered_at      TIMESTAMP WITH TIME ZONE
clicked_at        TIMESTAMP WITH TIME ZONE
created_at        TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
```

## API Endpoints

### Push Subscription Management

| Method | Path                            | Auth | Purpose                                      |
| ------ | ------------------------------- | ---- | -------------------------------------------- |
| POST   | `/v1/notifications/subscribe`   | JWT  | Register Web Push or extension subscription  |
| DELETE | `/v1/notifications/subscribe`   | JWT  | Unsubscribe                                  |
| GET    | `/v1/notifications/preferences` | JWT  | Get notification preferences                 |
| PUT    | `/v1/notifications/preferences` | JWT  | Update category toggles, severity thresholds |
| GET    | `/v1/notifications/history`     | JWT  | Get push notification log                    |

### Shield

| Method | Path                           | Auth          | Purpose                                                    |
| ------ | ------------------------------ | ------------- | ---------------------------------------------------------- |
| POST   | `/v1/shield/graph-sync`        | JWT (tier 2+) | Request a graph crawl                                      |
| GET    | `/v1/shield/graph-sync/status` | JWT           | Check sync status (pending/in-progress/complete)           |
| GET    | `/v1/shield/graph`             | JWT           | Get user's social graph summary                            |
| GET    | `/v1/shield/flagged-accounts`  | JWT           | Get flagged accounts in user's graph (for extension cache) |
| GET    | `/v1/shield/alerts`            | JWT           | Get Shield-specific alerts for the user                    |

## Extension Changes

### Service Worker

- Add WebSocket client to connect to gateway (authenticated via JWT from X SSO)
- Listen for `shield_alert` messages
- Call `chrome.notifications.create()` with title, body, icon
- Handle notification click → open dashboard to `action_url`

### Content Script

- New module: `shield-overlay.ts`
- Periodic sync of flagged accounts list from API (every 5 minutes)
- Store in `chrome.storage.local` for offline access
- Watch DOM mutations for account elements (same observer as observation collector)
- Inject visual indicators (avatar rings, tooltips, profile banners) for flagged accounts

### Manifest Changes

- Add `notifications` permission
- Add WebSocket connection to gateway URL in CSP

## Project Structure

```
services/shield/
├── src/
│   ├── __main__.py
│   ├── config.py
│   ├── worker.py           # RabbitMQ consumer — matches alerts to users
│   ├── matcher.py          # Graph matching logic
│   ├── dedup.py            # Redis-based deduplication
│   └── models.py           # Pydantic schemas
├── tests/
├── pyproject.toml
└── Dockerfile

services/push-notification/
├── src/
│   ├── __main__.py
│   ├── config.py
│   ├── worker.py           # RabbitMQ consumer — delivers notifications
│   ├── web_push.py         # VAPID signing + HTTP POST to push endpoints
│   ├── extension_relay.py  # Publishes to WS gateway for extension delivery
│   └── models.py
├── tests/
├── pyproject.toml
└── Dockerfile
```

## Phase 2: Radar (separate spec)

Radar covers broader situational awareness — not tied to a user's personal graph:

- Narrative tracking: push when a tracked hashtag/topic spikes
- Coordination spikes: push when burst detection fires
- Trend alerts: push when sentiment shifts on tracked topics
- Configurable watchlists (keywords, hashtags, accounts to monitor)

Radar consumes from the same alert infrastructure but has its own matching logic and subscription model.
