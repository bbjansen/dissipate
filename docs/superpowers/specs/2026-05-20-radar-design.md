# Radar — Situational Awareness Design Spec

**Date:** 2026-05-20
**Status:** Draft
**Phase:** 2 of 2 (Phase 1: Shield — personal graph protection)

## Overview

Radar is a situational awareness system that monitors the broader information environment — independent of any single user's social graph. Where Shield protects individual users by watching their personal connections, Radar watches the landscape: hashtag volume spikes, sentiment shifts, coordination surges, and narrative trends. Users define watchlists (keywords, hashtags, accounts) and receive push notifications when monitored items trigger configurable thresholds.

Radar reuses the existing push delivery pipeline (`q.push.deliver` and the push-notification worker) and extends the alert infrastructure with a new matching layer.

## Goals

- Alert users when tracked hashtags or keywords spike in volume (>3 sigma above baseline)
- Alert users when burst detection fires from the campaign detection Layer 1
- Alert users when sentiment shifts significantly on tracked topics
- Provide configurable watchlists with per-item notification preferences
- Log all radar events for audit trail and historical analysis

## Architecture

### New Components

| Component        | Type          | Purpose                                                                                  |
| ---------------- | ------------- | ---------------------------------------------------------------------------------------- |
| `services/radar` | Python worker | Consumes alerts + polls database for volume/sentiment spikes, matches against watchlists |
| Radar API module | NestJS module | CRUD endpoints for watchlist management                                                  |
| Radar dashboard  | React panels  | Watchlist management, alert feed, trend visualization                                    |

### New Infrastructure

| Resource           | Type           | Purpose                                                      |
| ------------------ | -------------- | ------------------------------------------------------------ |
| `q.radar.evaluate` | RabbitMQ queue | Alert relay for radar evaluation (bound to `alerts.trigger`) |
| `radar_watchlists` | Postgres table | Per-user watchlist items with notification preferences       |
| `radar_events`     | Postgres table | Audit trail of all radar-triggered events                    |

### Data Flow

```
Trigger Sources
├── alerts.trigger exchange (existing) ──→ q.radar.evaluate (new binding)
│   ├── campaign_detected alerts (burst / coordination)
│   └── score_update alerts (account flagged)
│
└── Periodic polling (radar worker cron loop)
    ├── Volume spike detection: count observations per hashtag/keyword in 15-min windows
    ├── Sentiment shift detection: compare current vs rolling 24h sentiment mean
    └── Burst relay: forward L1 burst flags from campaign detection

        ▼
  Radar Worker (new)
  ├── For each alert/spike:
  │   ├── Match against radar_watchlists (keyword ILIKE, hashtag exact, account ID)
  │   ├── Dedup: same (user_id, radar_alert_type, watchlist_item) in last 30 min?
  │   └── Publish to q.push.deliver (same pipeline as Shield)
  │
        ▼
  q.push.deliver (existing)
        ▼
  Push Notification Service (existing)
  ├── Web Push → Dashboard
  └── Extension relay → chrome.notifications
```

## Radar Worker

### Alert Types

| Alert Type Enum            | Description                                        | Trigger                                           | Min Severity |
| -------------------------- | -------------------------------------------------- | ------------------------------------------------- | ------------ |
| `radar_volume_spike`       | Tracked hashtag/keyword volume exceeds threshold   | Periodic poll: >3 sigma above 24h rolling mean    | medium       |
| `radar_sentiment_shift`    | Sentiment on tracked topic shifted significantly   | Periodic poll: delta > 0.3 from 24h rolling mean  | medium       |
| `radar_coordination_spike` | Burst detection fired on monitored accounts/topics | `campaign_detected` alert from `q.radar.evaluate` | high         |
| `radar_account_flagged`    | A watched account was flagged by the ML ensemble   | `score_update` alert from `q.radar.evaluate`      | medium       |

### Matching Logic

For **event-driven alerts** (from `q.radar.evaluate`):

| Alert Type          | Match Strategy                                                                                                                                                                     |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `campaign_detected` | Fetch campaign member IDs. Match any member against watchlist items where `item_type = 'account'`. Also check campaign hashtags against `item_type = 'hashtag'` watchlist entries. |
| `score_update`      | Match `entity_id` against watchlist items where `item_type = 'account'`.                                                                                                           |

For **periodic polling** (every 5 minutes):

| Detection       | Strategy                                                                                                                                                                                                                                 |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Volume spike    | For each active `hashtag` or `keyword` watchlist item, count observations in the last 15 minutes. Compare against the rolling 24h baseline (5-min buckets). Flag if current > mean + 3\*sigma.                                           |
| Sentiment shift | For each active `hashtag` or `keyword` watchlist item with `track_sentiment = true`, compute average sentiment from cognitive enrichment results in the last 15 minutes. Compare against 24h rolling mean. Flag if absolute delta > 0.3. |

### Output Message Schema

```json
{
  "user_id": "uuid",
  "alert_type": "radar_volume_spike",
  "severity": "high",
  "title": "Volume spike — #climatescam",
  "body": "Hashtag #climatescam surged to 847 posts/15min (baseline: 120). Z-score: 4.2.",
  "entity_id": "watchlist_item_id",
  "entity_type": "watchlist_item",
  "action_url": "/radar?item=abc123",
  "channels": ["web_push", "extension"],
  "metadata": {
    "watchlist_id": "uuid",
    "item_value": "#climatescam",
    "item_type": "hashtag",
    "current_count": 847,
    "baseline_mean": 120,
    "z_score": 4.2,
    "sigma_threshold": 3.0
  },
  "created_at": "ISO 8601"
}
```

### Deduplication

- Key: `(user_id, radar_alert_type, watchlist_item_id)`
- Window: 30 minutes (longer than Shield — situational alerts are less granular)
- Stored in Redis with TTL

### Polling Interval

- Volume spike check: every 5 minutes
- Sentiment shift check: every 5 minutes (runs in same cycle)
- Configurable via `RADAR_POLL_INTERVAL_S` environment variable (default: 300)

## Database Schema

### `radar_watchlists`

```sql
id                UUID PRIMARY KEY DEFAULT gen_random_uuid()
user_id           UUID NOT NULL REFERENCES dashboard_users(id)
item_type         TEXT NOT NULL              -- 'hashtag' | 'keyword' | 'account'
item_value        TEXT NOT NULL              -- '#climatescam' | 'vaccine mandate' | 'hashed_author_id'
label             TEXT                       -- user-friendly display name
-- Notification preferences
enabled           BOOLEAN NOT NULL DEFAULT true
min_severity      TEXT NOT NULL DEFAULT 'medium'
track_sentiment   BOOLEAN NOT NULL DEFAULT false
volume_threshold  REAL DEFAULT 3.0           -- sigma multiplier for volume spike detection
-- Metadata
created_at        TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
updated_at        TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
```

**Indexes:**

- `(user_id)` — fetch all watchlist items for a user
- `(item_type, item_value)` — reverse lookup: which users are watching this item?
- `(user_id, item_type, item_value)` UNIQUE — prevent duplicate entries

### `radar_events`

```sql
id                UUID PRIMARY KEY DEFAULT gen_random_uuid()
user_id           UUID NOT NULL
watchlist_item_id UUID REFERENCES radar_watchlists(id) ON DELETE SET NULL
alert_type        TEXT NOT NULL              -- radar_volume_spike, radar_sentiment_shift, etc.
severity          TEXT NOT NULL
title             TEXT NOT NULL
body              TEXT NOT NULL
-- Detection details
detection_data    JSONB NOT NULL DEFAULT '{}'::jsonb
  -- { "current_count": 847, "baseline_mean": 120, "z_score": 4.2, ... }
-- Delivery status
channel           TEXT                       -- 'web_push' | 'extension' | null (suppressed)
delivered_at      TIMESTAMP WITH TIME ZONE
created_at        TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
```

**Indexes:**

- `(user_id, created_at DESC)` — recent events for a user
- `(watchlist_item_id)` — events for a specific watchlist item

## API Endpoints

### Watchlist Management

| Method | Path                       | Auth | Purpose                               |
| ------ | -------------------------- | ---- | ------------------------------------- |
| GET    | `/v1/radar/watchlists`     | JWT  | List all watchlist items for the user |
| POST   | `/v1/radar/watchlists`     | JWT  | Create a new watchlist item           |
| PUT    | `/v1/radar/watchlists/:id` | JWT  | Update a watchlist item               |
| DELETE | `/v1/radar/watchlists/:id` | JWT  | Delete a watchlist item               |

### Radar Events

| Method | Path                     | Auth | Purpose                                     |
| ------ | ------------------------ | ---- | ------------------------------------------- |
| GET    | `/v1/radar/events`       | JWT  | Get recent radar events (paginated)         |
| GET    | `/v1/radar/events/stats` | JWT  | Get event counts by type and watchlist item |

### Trend Data (for dashboard charts)

| Method | Path                        | Auth | Purpose                                               |
| ------ | --------------------------- | ---- | ----------------------------------------------------- |
| GET    | `/v1/radar/trends/:item_id` | JWT  | Get volume/sentiment time series for a watchlist item |

## Dashboard — Radar Panel

Added as a new workspace within the Shield page or as a standalone Radar page. Panels:

| Panel            | Description                                                                |
| ---------------- | -------------------------------------------------------------------------- |
| Radar Watchlists | CRUD table of active watchlist items with enable/disable toggles           |
| Radar Alert Feed | Real-time feed of radar events with severity badges                        |
| Trend Chart      | Time-series chart (volume + sentiment overlay) for selected watchlist item |
| Radar Summary    | KPI cards: active watchlists, events today, top-spiking items              |

## Project Structure

```
services/radar/
├── src/
│   └── radar_worker/
│       ├── __init__.py
│       ├── __main__.py          # Entry point: python -m radar_worker
│       ├── config.py            # Environment-based configuration
│       ├── worker.py            # RabbitMQ consumer + periodic poll loop
│       ├── matcher.py           # Watchlist matching logic (event-driven + periodic)
│       ├── volume_detector.py   # Volume spike detection (sigma-based)
│       ├── sentiment_detector.py # Sentiment shift detection
│       ├── dedup.py             # Redis-based deduplication (30 min window)
│       └── models.py            # Pydantic schemas
├── tests/
│   ├── __init__.py
│   ├── conftest.py
│   ├── test_models.py
│   ├── test_dedup.py
│   ├── test_matcher.py
│   ├── test_volume_detector.py
│   ├── test_sentiment_detector.py
│   └── test_worker.py
├── pyproject.toml
└── Dockerfile

apps/api/src/app/modules/radar/
├── radar.module.ts
├── radar.controller.ts
├── radar-watchlist.repository.ts
├── radar-event.repository.ts
└── dto/
    ├── create-watchlist-item.dto.ts
    ├── update-watchlist-item.dto.ts
    ├── watchlist-item.dto.ts
    └── radar-event.dto.ts

apps/dashboard/src/features/radar/
├── radar.page.tsx
├── radar.workspace.ts
├── hooks/
│   └── useRadarRpc.ts
├── panels/
│   ├── index.tsx
│   ├── RadarWatchlistPanel.tsx
│   ├── RadarAlertFeedPanel.tsx
│   ├── RadarTrendChartPanel.tsx
│   └── RadarSummaryPanel.tsx
└── components/
    └── WatchlistItemForm.tsx

infrastructure/database/schema/
├── radar-watchlists.schema.ts
└── radar-events.schema.ts
```
