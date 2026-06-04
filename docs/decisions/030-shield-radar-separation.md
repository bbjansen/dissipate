# ADR-030: Shield/Radar Product Separation

**Date:** 2026-05-21
**Status:** Accepted

## Context

Shield and Radar are two distinct products with different responsibilities. During implementation, graph sync and network scanning logic was placed in the Shield module. This ADR clarifies the boundary.

## Decision

### Shield = Firewall + Active Protection

Shield protects the user in real-time while they browse. It modifies the DOM, blocks content, and actively defends against threats.

**Responsibilities:**

- Feed filter rules engine (hide/flag tweets matching user-defined rules)
- In-page overlays (visual warnings on flagged accounts in the X DOM)
- Threat blocking (malware links, phishing URLs, scam content)
- Audit trail (what was blocked/flagged, when, which rule)
- Score sync (pull server-enriched scores to improve local filter accuracy)
- Interaction reporting (track which accounts the user interacts with)

**API Endpoints (Shield owns):**

- `POST /v1/shield/interactions` — report user interactions
- `POST /v1/shield/audit` — upload filter audit events
- `GET /v1/shield/account-scores` — pull enriched scores for filter engine

**Extension (Shield owns):**

- `feed-filter.ts` — rule evaluation engine
- `dom-filter.ts` — DOM manipulation (hide/flag)
- `shield-overlay.ts` — in-page visual indicators on flagged accounts
- `shield-audit.ts` — local audit trail (SQLite)
- `shield-score-sync.ts` — periodic score pull from server
- `shield-cache.ts` — flagged accounts cache for overlay lookups

**Worker:** `services/shield/` — consumes alerts, matches against user_graph, checks user notification preferences, publishes personalized push messages for Shield-specific alerts (bot follower, campaign exposure, suspicious interaction).

### Radar = Network Scanner + Data Collector

Radar proactively scans the user's social network for threats and collects their timeline data for the CIB detection pipeline. It is passive — it observes, analyzes, and reports. It never modifies the DOM or blocks content.

**Responsibilities:**

- Network scanning (crawl user's followers/following via graph sync)
- Timeline collection (grab user's feed every 30 minutes)
- Threat detection (cross-reference network against flagged accounts)
- Scan reports (history, health score, quarantine list)
- Watchlist monitoring (track user-defined topics/hashtags/accounts)
- Volume/sentiment detection (narrative spike detection)
- Scan result notifications (push alerts when threats found)

**API Endpoints (Radar owns):**

- `POST /v1/radar/scan` — trigger network scan
- `GET /v1/radar/scan/status` — scan progress
- `GET /v1/radar/scan/report` — scan history
- `POST /v1/radar/scan/results` — collector posts scan results (internal)
- `GET /v1/radar/network` — network summary + health score
- `GET /v1/radar/threats` — quarantine list (flagged accounts in user's graph)
- Watchlist CRUD, events, event stats, trends

**Extension (Radar owns):**

- `radar-scrape.ts` — periodic timeline scrape every 30 minutes via chrome.alarms
- Collects observations from user's timeline and feeds them into the pipeline
- Tier 1: local SQLite only
- Tier 2: pseudonymized metadata upload (no text)
- Tier 3: full upload including text_excerpt

**Worker:** `services/radar/` — consumes alerts for watchlist matching, runs periodic volume/sentiment detection, handles scan-complete events, publishes Radar-specific push notifications.

### Shared Resources

- `user_graph` table — both modules read/write. Shield writes interaction edges, Radar writes follower/following edges from graph sync.
- `push.deliver` exchange — both publish personalized push notifications through the same delivery pipeline.
- `alerts.trigger` exchange — both consume alerts, but from different queues (`q.alert.push` for Shield, `q.radar.evaluate` for Radar).

### Data Collection Value Proposition

Radar users pay with their data. By allowing Radar to scan their timeline every 30 minutes, users contribute observations to the collective CIB detection pipeline. This benefits all users:

- More observations = better campaign detection
- More accounts scored = more accurate bot detection
- More graph data = stronger coordination signal

This is the incentive for Tier 2/3 — users get network scanning and threat detection in exchange for contributing pseudonymized data.

## File Ownership

### Shield Module (`apps/api/src/app/modules/shield/`)

```
shield.controller.ts        — interactions, audit, account-scores
shield.module.ts
shield-audit.repository.ts
dto/interaction-report.dto.ts
dto/shield-audit.dto.ts
```

### Radar Module (`apps/api/src/app/modules/radar/`)

```
radar.controller.ts          — scan, threats, network, watchlists, events, trends
radar.module.ts
graph.repository.ts          — user_graph queries (moved from Shield)
scan.dispatcher.ts           — scan job scheduling (moved from Shield, renamed)
scan.ingestion.ts            — scan result processing (moved from Shield, renamed)
radar-watchlist.repository.ts
radar-event.repository.ts
dto/scan-summary.dto.ts      — (moved from Shield graph-summary.dto.ts)
dto/scan-result.dto.ts       — (moved from Shield graph-sync-result.dto.ts)
dto/request-scan.dto.ts      — (moved from Shield request-graph-sync.dto.ts)
dto/create-watchlist-item.dto.ts
dto/update-watchlist-item.dto.ts
dto/watchlist-item.dto.ts
dto/radar-event.dto.ts
```

## Consequences

- Clear product boundary: Shield = active defense, Radar = passive intelligence
- Each module is self-contained with its own endpoints, repositories, and workers
- Shield imports nothing from Radar except `GraphRepository` (for interaction upserts via shared `user_graph` table)
- Radar publishes its own alerts directly to `push.deliver` — doesn't route through Shield
- Dashboard has two separate pages: `/shield` (firewall controls) and `/radar` (scanner + analytics)
