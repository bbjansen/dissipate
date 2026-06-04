# Radar "Antivirus Scanner" Refactor — Design Spec

**Date:** 2026-05-20
**Status:** Draft
**Supersedes:** Portions of `2026-05-20-shield-push-notifications-design.md` (graph sync sections) and `2026-05-20-radar-design.md` (scope expansion)

## Overview

This refactor redefines the boundary between Shield and Radar using a security-product metaphor:

- **Shield = Firewall** — real-time protection while the user actively browses. Filter rules, in-page overlays, audit trail. Runs in the content script and reacts to what the user sees right now.
- **Radar = Antivirus Scanner** — proactive threat detection. Scans the user's follower/following network, runs periodic timeline scrapes, monitors watchlists, detects volume/sentiment spikes, and produces scan reports. Runs in the background whether or not the user is browsing.

Most code already exists across the Shield and Radar modules. This refactor moves graph-scanning responsibilities from Shield to Radar, adds a periodic timeline scrape to the extension, and enforces the three-tier consent model (ADR-010) across all Radar operations.

## Goals

1. Consolidate all "scanning" behavior under Radar — graph sync, flagged account detection, network health assessment
2. Keep Shield focused on real-time filtering and in-page protection
3. Add periodic timeline scraping via `chrome.alarms` for background observation collection
4. Enforce tier-aware behavior at every layer (extension, API, worker)
5. Preserve backward compatibility — `user_graph` table is shared, Shield still reads from it for overlay matching

## What Moves from Shield to Radar

### API Module

| Current Location                                                | New Location                                             | File          |
| --------------------------------------------------------------- | -------------------------------------------------------- | ------------- |
| `apps/api/src/app/modules/shield/graph.repository.ts`           | `apps/api/src/app/modules/radar/graph.repository.ts`     | Move as-is    |
| `apps/api/src/app/modules/shield/graph-sync.dispatcher.ts`      | `apps/api/src/app/modules/radar/scan.dispatcher.ts`      | Rename + move |
| `apps/api/src/app/modules/shield/graph-sync.ingestion.ts`       | `apps/api/src/app/modules/radar/scan.ingestion.ts`       | Rename + move |
| `apps/api/src/app/modules/shield/dto/graph-summary.dto.ts`      | `apps/api/src/app/modules/radar/dto/scan-summary.dto.ts` | Rename types  |
| `apps/api/src/app/modules/shield/dto/graph-sync-result.dto.ts`  | `apps/api/src/app/modules/radar/dto/scan-result.dto.ts`  | Rename types  |
| `apps/api/src/app/modules/shield/dto/request-graph-sync.dto.ts` | `apps/api/src/app/modules/radar/dto/request-scan.dto.ts` | Rename types  |

### What Shield Keeps

| File                            | Responsibility                                                         |
| ------------------------------- | ---------------------------------------------------------------------- |
| `shield.controller.ts`          | Filter rules CRUD (extension RPC), interactions, audit, account scores |
| `shield-audit.repository.ts`    | `filter_audit` / `shield_audit_events` table queries                   |
| `shield.module.ts`              | Reduced module — no graph sync providers                               |
| `dto/shield-audit.dto.ts`       | Audit event + score DTOs                                               |
| `dto/interaction-report.dto.ts` | Extension interaction reports                                          |

Shield retains these endpoints unchanged:

| Method | Path                        | Purpose                                              |
| ------ | --------------------------- | ---------------------------------------------------- |
| POST   | `/v1/shield/interactions`   | Extension reports interactions with flagged accounts |
| POST   | `/v1/shield/audit`          | Batch upload pseudonymized filter audit events       |
| GET    | `/v1/shield/account-scores` | Score sync for extension filter engine               |

Shield imports `GraphRepository` from Radar module (exported) for the interaction upsert in `POST /v1/shield/interactions`.

## New Radar API Endpoints

These replace the Shield graph endpoints. The Radar controller (`apps/api/src/app/modules/radar/radar.controller.ts`) handles both the migrated graph-scan endpoints and the existing watchlist/alert endpoints.

### Scan Endpoints (migrated from Shield)

| Method | Path                     | Auth                | Replaces                             | Purpose                                             |
| ------ | ------------------------ | ------------------- | ------------------------------------ | --------------------------------------------------- |
| POST   | `/v1/radar/scan`         | JWT (tier 2+)       | `POST /v1/shield/graph-sync`         | Request a network scan (graph crawl)                |
| GET    | `/v1/radar/scan/status`  | JWT                 | `GET /v1/shield/graph-sync/status`   | Check scan status                                   |
| GET    | `/v1/radar/threats`      | JWT                 | `GET /v1/shield/flagged-accounts`    | Flagged accounts in user's network                  |
| GET    | `/v1/radar/network`      | JWT                 | `GET /v1/shield/graph`               | Network summary (follower/following/flagged counts) |
| POST   | `/v1/radar/scan/results` | API Key (collector) | `POST /v1/shield/graph-sync/results` | Internal: collector delivers crawl results          |

### Existing Radar Endpoints (unchanged)

| Method | Path                       | Auth | Purpose                     |
| ------ | -------------------------- | ---- | --------------------------- |
| GET    | `/v1/radar/watchlists`     | JWT  | List user's watchlist items |
| POST   | `/v1/radar/watchlists`     | JWT  | Create watchlist item       |
| PUT    | `/v1/radar/watchlists/:id` | JWT  | Update watchlist item       |
| DELETE | `/v1/radar/watchlists/:id` | JWT  | Delete watchlist item       |
| GET    | `/v1/radar/events`         | JWT  | Get radar event history     |

### New Endpoint

| Method | Path                    | Auth | Purpose                                                           |
| ------ | ----------------------- | ---- | ----------------------------------------------------------------- |
| GET    | `/v1/radar/scan/report` | JWT  | Scan report — last scan time, threats found, network health score |

## Radar API Module Structure

```
apps/api/src/app/modules/radar/
  radar.module.ts
  radar.controller.ts          # Watchlist CRUD + scan endpoints (merged)
  scan.dispatcher.ts           # ex graph-sync.dispatcher — queues scan jobs
  scan.ingestion.ts            # ex graph-sync.ingestion — processes crawl results
  graph.repository.ts          # ex shield/graph.repository — user_graph queries
  radar.repository.ts          # Watchlist + radar_events queries (existing)
  dto/
    request-scan.dto.ts
    scan-result.dto.ts
    scan-summary.dto.ts
    watchlist.dto.ts            # existing
    radar-event.dto.ts          # existing
```

`radar.module.ts` exports `GraphRepository` so Shield can import it for interaction upserts.

## Extension Changes

### Periodic Timeline Scrape

New alarm-driven background scrape that collects observations even when the user is not actively browsing X.

#### Implementation

Add to `extension/src/background/service-worker.ts`:

```
RADAR_SCRAPE_ALARM = 'dissipate_radar_scrape'
chrome.alarms.create(RADAR_SCRAPE_ALARM, { periodInMinutes: 30 });
```

New module: `extension/src/background/radar-scrape.ts`

**Strategy: Offscreen Document**

MV3 service workers cannot access DOM. Use `chrome.offscreen.createDocument()` to load an offscreen page that:

1. Injects the same content script pipeline (observation collector + X adapter)
2. Navigates to `x.com/home` using a hidden iframe or direct fetch with stored auth cookies
3. Scrolls the timeline to trigger `MutationObserver` collection
4. Collects observations into a batch
5. Sends the batch back to the service worker via `chrome.runtime.sendMessage`

The offscreen document is created on alarm fire, runs for up to 2 minutes, then self-closes.

**Manifest changes:**

- Add `"offscreen"` permission
- Add offscreen document entry: `"offscreen": { "reasons": ["DOM_SCRAPING"], "justification": "Periodic timeline collection for threat detection" }`

#### Tier-Aware Behavior

| Tier   | Scrape Behavior                                                              | Data Destination              |
| ------ | ---------------------------------------------------------------------------- | ----------------------------- |
| Tier 1 | Collect observations, store in local SQLite (OPFS) only                      | Local SQLite                  |
| Tier 1 | Run local ONNX bot scoring on collected observations                         | Local SQLite                  |
| Tier 1 | Local co-posting detection (same author, multiple posts in window)           | Local SQLite                  |
| Tier 2 | All Tier 1 + upload pseudonymized observations (no `text_excerpt`) to server | `POST /v1/observations/batch` |
| Tier 2 | Graph sync available (server crawls follower list)                           | `POST /v1/radar/scan`         |
| Tier 3 | All Tier 2 + upload full observations including `text_excerpt`               | `POST /v1/observations/batch` |
| Tier 3 | Full graph sync with one-hop expansion                                       | `POST /v1/radar/scan`         |

#### Scrape Flow

```
chrome.alarms (every 30 min)
    │
    ▼
radar-scrape.ts
    ├── Check tier (ConfigManager.getTier())
    ├── Create offscreen document
    ├── Offscreen doc loads x.com/home, runs observation collector
    ├── Observations collected into batch
    │
    ├── Tier 1:
    │   └── Store in local SQLite via getStore()
    │       └── Run local ONNX bot scoring
    │
    ├── Tier 2:
    │   ├── Store in local SQLite
    │   ├── Strip text fields from observations
    │   └── Upload to POST /v1/observations/batch
    │
    └── Tier 3:
        ├── Store in local SQLite
        └── Upload full observations to POST /v1/observations/batch
```

### Shield Cache Update

The extension's `shield-cache.ts` currently fetches flagged accounts from `GET /v1/shield/flagged-accounts`. Update to fetch from `GET /v1/radar/threats` instead. The response shape stays the same (the `FlaggedAccountsEnvelope` type).

### Extension File Changes Summary

| File                                         | Change                                                                    |
| -------------------------------------------- | ------------------------------------------------------------------------- |
| `extension/src/background/service-worker.ts` | Add `RADAR_SCRAPE_ALARM`, import + call `initRadarScrape()`               |
| `extension/src/background/radar-scrape.ts`   | **New** — alarm handler, offscreen document lifecycle, tier-aware upload  |
| `extension/src/background/shield-cache.ts`   | Update endpoint from `/v1/shield/flagged-accounts` to `/v1/radar/threats` |
| `extension/src/offscreen/radar-scrape.html`  | **New** — offscreen document entry point                                  |
| `extension/src/offscreen/radar-scrape.ts`    | **New** — loads observation collector in offscreen context                |
| `extension/manifest.json`                    | Add `offscreen` permission                                                |

## Radar Worker Changes

The existing `services/radar/src/radar_worker/` already handles watchlist matching, volume spike detection, and sentiment shift detection. This refactor adds network scan awareness.

### New Alert Types

Add to `models.py` `RadarAlertType`:

| Alert Type             | Description                                                                |
| ---------------------- | -------------------------------------------------------------------------- |
| `radar_scan_complete`  | Network scan finished — summary of findings                                |
| `radar_new_threat`     | Newly flagged account detected in user's network (from graph sync results) |
| `radar_network_health` | Periodic network health assessment                                         |

### New: Graph-Aware Matching

The Radar worker gains a new consumer binding on `q.graph.sync.complete` (published by the API's `scan.ingestion.ts` when a crawl finishes). On receipt:

1. Load the user's flagged accounts from the scan results
2. Cross-reference against the user's watchlist (account-type items)
3. Generate `radar_new_threat` alerts for newly discovered flagged accounts
4. Publish scan-complete summary to `q.push.deliver`

### Worker File Changes

| File                                         | Change                                                                                    |
| -------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `services/radar/src/radar_worker/worker.py`  | Add consumer for `q.graph.sync.complete`, add `_process_scan_complete()`                  |
| `services/radar/src/radar_worker/models.py`  | Add `radar_scan_complete`, `radar_new_threat`, `radar_network_health` to `RadarAlertType` |
| `services/radar/src/radar_worker/matcher.py` | Add `match_scan_results()` for graph-based matching                                       |

## Dashboard Changes

The current `apps/dashboard/src/app/radar/page.tsx` already has a `ConnectLanding`, `SyncingState`, and `ThreatDashboard` component. The refactor updates data sources and adds scan-specific UI.

### Data Source Changes

| Current                            | New                                         |
| ---------------------------------- | ------------------------------------------- |
| `GET /stats/personal` (generic)    | `GET /v1/radar/scan/report` (scan-specific) |
| `GET /v1/shield/flagged-accounts`  | `GET /v1/radar/threats`                     |
| `GET /v1/shield/graph`             | `GET /v1/radar/network`                     |
| `GET /v1/shield/graph-sync/status` | `GET /v1/radar/scan/status`                 |

### New Dashboard Panels

Add to `apps/dashboard/src/features/radar/panels/`:

| Panel                         | Purpose                                                                   |
| ----------------------------- | ------------------------------------------------------------------------- |
| `RadarScanStatusPanel.tsx`    | Last scan time, next scheduled scan, scan progress bar, "Scan Now" button |
| `RadarQuarantinePanel.tsx`    | Flagged accounts list with severity, scores, unfollow recommendation      |
| `RadarNetworkHealthPanel.tsx` | Network health score (% clean accounts), trend over time                  |
| `RadarScanHistoryPanel.tsx`   | Historical scan results — date, threats found, accounts scanned           |

### Updated Workspace Config

Add new panels to `radar.workspace.ts` and update the `overview` preset to include scan status and quarantine panels:

```
overview preset:
  Top:    Scan Status (30%) | Radar Summary (70%)
  Middle: Quarantine List (50%) | Alert Feed (50%)
  Bottom: Watchlists (full width)

analyst preset:
  Top:    Scan Status (25%) | Network Health (25%) | Radar Summary (50%)
  Middle: Quarantine List (50%) | Alert Feed (50%)
  Bottom: Watchlists (50%) | Trend Chart (50%)
```

### Radar Page (page.tsx) Updates

- "Scan Now" button triggers `POST /v1/radar/scan` and polls `/v1/radar/scan/status`
- Scan status banner shows: "Last scan: 2h ago | Next scan: in 28 min | Found 3 threats"
- `ThreatDashboard` fetches from `/v1/radar/scan/report` instead of `/stats/personal`
- `ConnectLanding` copy updated to emphasize the "antivirus scanner" metaphor

### Dashboard File Changes

| File                                                                   | Change                                          |
| ---------------------------------------------------------------------- | ----------------------------------------------- |
| `apps/dashboard/src/app/radar/page.tsx`                                | Update API calls from Shield to Radar endpoints |
| `apps/dashboard/src/features/radar/hooks/useRadarRpc.ts`               | Update endpoint URLs                            |
| `apps/dashboard/src/features/radar/panels/RadarSummaryPanel.tsx`       | Add scan status KPI                             |
| `apps/dashboard/src/features/radar/panels/RadarScanStatusPanel.tsx`    | **New**                                         |
| `apps/dashboard/src/features/radar/panels/RadarQuarantinePanel.tsx`    | **New**                                         |
| `apps/dashboard/src/features/radar/panels/RadarNetworkHealthPanel.tsx` | **New**                                         |
| `apps/dashboard/src/features/radar/panels/RadarScanHistoryPanel.tsx`   | **New**                                         |
| `apps/dashboard/src/features/radar/panels/index.tsx`                   | Register new panel components                   |
| `apps/dashboard/src/features/radar/radar.workspace.ts`                 | Add panel definitions + update presets          |

## Database

### Shared Tables (no migration needed)

The `user_graph` table is shared between Shield and Radar. Both modules read from it:

- **Radar** writes to it (graph sync results, scan ingestion)
- **Shield** reads from it (overlay matching via `GraphRepository.getUsersWithTarget()`)
- **Shield** writes interaction edges (`POST /v1/shield/interactions`)

No schema changes to `user_graph`.

### Existing Radar Tables (no migration needed)

- `radar_watchlists` — per-user watchlist items
- `radar_events` — audit trail of radar-triggered events

### New Column

Add to `radar_events`:

```sql
scan_id UUID REFERENCES radar_scans(id)  -- NULL for non-scan events
```

### New Table: `radar_scans`

```sql
CREATE TABLE radar_scans (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES users(user_id),
  scan_type       TEXT NOT NULL DEFAULT 'graph_sync',  -- 'graph_sync' | 'timeline_scrape' | 'manual'
  status          TEXT NOT NULL DEFAULT 'pending',     -- 'pending' | 'in_progress' | 'complete' | 'failed'
  requested_at    TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  completed_at    TIMESTAMP WITH TIME ZONE,
  accounts_scanned  INTEGER,
  threats_found     INTEGER,
  network_health    REAL,                              -- 0.0-1.0 (% clean accounts)
  metadata        JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at      TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX idx_radar_scans_user_id ON radar_scans (user_id, created_at DESC);
```

This replaces the Redis-only sync state tracking in `GraphSyncDispatcher`. Redis is still used for in-flight state (TTL-based), but completed scans are persisted to Postgres for scan history.

## RabbitMQ

### New Queue

| Queue                   | Purpose                                                                                                        |
| ----------------------- | -------------------------------------------------------------------------------------------------------------- |
| `q.graph.sync.complete` | Published by `scan.ingestion.ts` when a graph crawl finishes. Consumed by Radar worker for post-scan matching. |

### Renamed Queue (conceptual, same physical queue)

The existing `q.graph.sync` queue remains unchanged — it is the priority queue for graph crawl jobs consumed by the data collector. The API's `scan.dispatcher.ts` publishes to it (same as before, just from a new file path).

## Migration Plan

### Phase 1: API Module Split

1. Create `apps/api/src/app/modules/radar/` directory
2. Move `graph.repository.ts`, `graph-sync.dispatcher.ts` (rename to `scan.dispatcher.ts`), `graph-sync.ingestion.ts` (rename to `scan.ingestion.ts`) from Shield to Radar
3. Move related DTOs
4. Update `radar.module.ts` to register moved providers, export `GraphRepository`
5. Update `shield.module.ts` to import `RadarModule` and inject `GraphRepository` for interactions
6. Add scan endpoints to `radar.controller.ts`
7. Remove graph endpoints from `shield.controller.ts`
8. Add redirect middleware: old Shield graph paths return 301 to new Radar paths (temporary, 1 release cycle)

### Phase 2: Extension Periodic Scrape

1. Add `radar-scrape.ts` and offscreen document
2. Add `RADAR_SCRAPE_ALARM` to service worker
3. Update `shield-cache.ts` endpoint URL
4. Update manifest with `offscreen` permission
5. Test tier-aware behavior at each tier level

### Phase 3: Dashboard + Worker

1. Add new Radar panels (scan status, quarantine, network health, scan history)
2. Update `page.tsx` and hooks to use new Radar endpoints
3. Update workspace presets
4. Add `q.graph.sync.complete` consumer to Radar worker
5. Add `radar_scans` table migration
6. Add scan report endpoint

### Phase 4: Cleanup

1. Remove redirect middleware after 1 release cycle
2. Remove any remaining Shield graph-sync references
3. Update documentation and API docs
