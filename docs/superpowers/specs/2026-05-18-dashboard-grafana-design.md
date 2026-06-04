# Dashboard, Notifications & Grafana Ops Stack — Design Spec

**Date:** 2026-05-18
**Status:** Approved
**Branch:** TBD (created at implementation time)

## Overview

Extend the existing Next.js 14 analyst dashboard with new pages (home overview, account explorer, alert center, global network view), add role-gated access for public/analyst audiences, persist alerts and score history for visualization, and deploy a Grafana + Prometheus stack for infrastructure observability. Everything hosted in Docker Compose.

## Architecture

**Two separate concerns:**

1. **Product Dashboard (Next.js)** — the analyst/researcher experience. Campaign investigation, account exploration, coordination visualizations, alert center. Role-gated: analysts see full controls, public users see read-only summaries.
2. **Grafana Ops Stack** — infrastructure monitoring. Prometheus scrapes metrics from all services. Pre-provisioned dashboards for pipeline health, queue depths, worker performance, database stats. No custom code, just config.

**Approach:** Single Next.js app with role-based rendering (Approach A). Auth middleware checks JWT role claim (`analyst`, `guardian`, `staff`, `public`). Server-side field omission for public users, not just client-side hiding.

---

## 1. Page Structure & Role Gating

| Route             | Purpose                                               | Analyst                                  | Public                                         |
| ----------------- | ----------------------------------------------------- | ---------------------------------------- | ---------------------------------------------- |
| `/`               | Overview dashboard — KPIs, live activity, top threats | Full scores, raw counts                  | Aggregated stats, no raw IDs                   |
| `/accounts`       | Account explorer — sortable table, risk heatmap       | All accounts, full scores, actions       | Only flagged accounts (automation_score > 0.5) |
| `/accounts/[id]`  | Account deep-dive — score history, timeline, edges    | Full detail, observation list            | Score summary, no raw observations             |
| `/campaigns`      | (existing) Campaign list                              | Full workflow                            | Read-only, confirmed campaigns only            |
| `/campaigns/[id]` | (existing) Campaign detail                            | Guardian voting, actions                 | Read-only evidence, no voting                  |
| `/alerts`         | CIB alert feed — threshold crossings, new clusters    | All alerts, acknowledge/dismiss          | High-severity only, read-only                  |
| `/network`        | Global coordination graph — Sigma.js visualization    | Filter by score/type/time, click-through | Same graph, no account detail links            |

Auth model: existing JWT auth with role claim. New middleware checks role per route segment. Public users get restricted API responses (fields omitted server-side).

---

## 2. New API Endpoints

### Stats & Overview (`/v1/stats`)

- `GET /v1/stats/overview` — total observations, accounts, edges, active collectors, open campaigns, alerts (24h). Cached 30s.
- `GET /v1/stats/throughput` — observations per hour over last 24h (time-bucketed). Powers home sparkline.
- `GET /v1/stats/score-distribution` — histogram buckets for automation_score and coordination_score across all accounts.

### Accounts (`/v1/accounts`)

- `GET /v1/accounts` — paginated, sortable by automation_score, coordination_score, observation_count. Query params: `sort`, `order`, `page`, `limit`, `min_score`. Role filter: public users only see accounts with automation_score > 0.5.
- `GET /v1/accounts/:id` — full account detail: scores, first/last seen, observation_count. Public: no raw platform_author_id.
- `GET /v1/accounts/:id/observations` — paginated observation list. Public: hidden.
- `GET /v1/accounts/:id/edges` — edges with weights and peer info. Public: anonymized peers.
- `GET /v1/accounts/:id/score-history` — from `account_score_snapshots` table.

### Alerts (`/v1/alerts`)

- `GET /v1/alerts` — paginated, filterable by severity and type.
- `POST /v1/alerts/:id/acknowledge` — analyst marks alert as seen.
- `POST /v1/alerts/:id/dismiss` — analyst dismisses false positive.

### Network (`/v1/network`)

- `GET /v1/network/graph` — global coordination graph (all edges + connected accounts). Time window filter. Paginated.

### Trust Scores (already spec'd)

- `GET /v1/trust-scores` — band distribution, mean score, total collectors.

---

## 3. Dashboard Components

### Home Page (`/`)

| Component                | Visualization                                                                                       | Data Source                                                |
| ------------------------ | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `KpiCardRow`             | 4 cards: observations, accounts, edges, active campaigns                                            | `GET /stats/overview`                                      |
| `ThroughputSparkline`    | Recharts area chart, obs/hour, 24h window, auto-refreshes 30s                                       | `GET /stats/throughput`                                    |
| `ScoreDistributionChart` | Recharts histogram — automation score buckets (0.0-1.0 in 0.1 steps), red above 0.5                 | `GET /stats/score-distribution`                            |
| `RecentAlertsFeed`       | Scrollable list, severity-colored left border, timestamp + title + link. Max 20. Live via WebSocket | `GET /alerts?limit=20` + Socket.IO                         |
| `TopSuspiciousAccounts`  | Mini table — top 5 by coordination_score, score trend sparkline, click-through                      | `GET /accounts?sort=coordination_score&order=desc&limit=5` |
| `CollectorHealthSummary` | Trust score band distribution as stacked bar (A/B/C/D)                                              | `GET /trust-scores`                                        |

### Account Explorer (`/accounts`)

| Component        | Details                                                                                                                                                                                     |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AccountTable`   | Paginated, columns: pseudonym (truncated hash), platform icon, automation_score, coordination_score, observation_count, first_seen, last_seen. Sortable. Client-side search by hash prefix. |
| `ScoreHeatmap`   | Recharts scatter plot — x=automation, y=coordination, color intensity by observation_count. Click to navigate.                                                                              |
| `AccountFilters` | Score range sliders, platform dropdown, date range picker                                                                                                                                   |

### Account Detail (`/accounts/[id]`)

| Component                    | Details                                                                                        |
| ---------------------------- | ---------------------------------------------------------------------------------------------- |
| `AccountScoreCard`           | Large gauges — automation + coordination (Recharts radial bar), rank badge per spec tier table |
| `ScoreHistoryChart`          | Recharts line chart — automation (red) + coordination (blue) over time                         |
| `AccountObservationTimeline` | Bar chart — observation count per hour, click to filter                                        |
| `AccountEdgeList`            | Table — peer hash, edge type, weight, window timestamp. Color-coded per spec edge type table   |
| `AccountNetworkMini`         | Small Sigma.js graph — this account centered, 1-hop neighbors                                  |

### Alert Center (`/alerts`)

| Component      | Details                                                                                                                    |
| -------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `AlertFeed`    | Full-page scrollable feed. Severity badge, type icon, title, body, timestamp, linked entity. Analyst: acknowledge/dismiss. |
| `AlertFilters` | Severity toggle buttons, type dropdown, date range                                                                         |
| `AlertStats`   | Top bar — counts by severity over last 24h, trend arrow                                                                    |

### Network View (`/network`)

| Component            | Details                                                                                                                                 |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `GlobalNetworkGraph` | Full-page Sigma.js + Graphology. Force-atlas2 layout. Node size = coordination_score, color = community, edge style per spec (8 types). |
| `NetworkLegend`      | Edge type legend matching spec color/style table                                                                                        |
| `NetworkFilters`     | Time window slider, min edge weight, platform filter, score threshold                                                                   |

### Shared/Updated

| Component                   | Details                                                                               |
| --------------------------- | ------------------------------------------------------------------------------------- |
| `ConnectionStatusIndicator` | Green/amber/red dot in top nav (live/reconnecting/disconnected)                       |
| `ToastNotifications`        | High-confidence (>=0.8) = persistent toast with action link. Lower = 8s auto-dismiss. |
| `RoleGate`                  | Wrapper — renders children only if user role matches                                  |

---

## 4. Real-Time Data Flow

### Event routing to components

| Event                    | Source                                     | Dashboard Effect                                                                                                       |
| ------------------------ | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| `score_update`           | ML worker -> alert-publisher -> WS gateway | Invalidate account query cache. If `/accounts/[id]` open, animate score gauges. Home `TopSuspiciousAccounts` re-sorts. |
| `campaign_alert`         | Campaign detection -> WS gateway           | Prepend to `RecentAlertsFeed`. Persistent toast if confidence >= 0.8. New row in `/alerts`.                            |
| `guardian_vote_recorded` | Guardian vote -> WS gateway                | `QuorumCounter` updates live in campaign detail.                                                                       |
| `campaign_state_reset`   | FedRecover rollback -> WS gateway          | Toast warning. All caches invalidated.                                                                                 |

### Room subscriptions

- Home: joins `alerts` room
- Account detail: joins `account:{platform_author_id}` room
- Campaign detail: joins `campaign:{id}` room (existing)
- Alert center: joins `alerts` room

### Cache invalidation

TanStack Query with `staleTime: 30_000`. Socket events call `queryClient.invalidateQueries()` for targeted refresh. Zustand `ui.store` holds transient client state (filters, sidebar). On reconnect, all stale queries refetch automatically.

---

## 5. Grafana Operations Stack

### New containers

| Service             | Image                                         | Port     | Purpose                           |
| ------------------- | --------------------------------------------- | -------- | --------------------------------- |
| `prometheus`        | prom/prometheus:v2.53.0                       | 9090     | Scrapes all services every 15s    |
| `grafana`           | grafana/grafana:11.1.0                        | 3003     | Dashboards, anonymous auth in dev |
| `postgres-exporter` | prometheuscommunity/postgres-exporter:v0.15.0 | internal | Postgres metrics                  |
| `redis-exporter`    | oliver006/redis_exporter:v1.61.0              | internal | Redis metrics                     |

### Metrics instrumentation

| Service           | Library             | Key Metrics                                                                                               |
| ----------------- | ------------------- | --------------------------------------------------------------------------------------------------------- |
| API (NestJS)      | `prom-client`       | `http_requests_total`, `http_request_duration_seconds`, `observations_ingested_total`, `dedup_hit_rate`   |
| Analysis pipeline | `prom-client`       | `messages_processed_total{queue}`, `message_processing_duration_seconds{queue}`                           |
| Python workers    | `prometheus_client` | `messages_processed_total{worker}`, `message_processing_duration_seconds{worker}`, `errors_total{worker}` |
| WebSocket gateway | `prom-client`       | `ws_connections_active`, `ws_events_emitted_total{event_type}`                                            |

### External (no code changes)

- RabbitMQ: Prometheus plugin at `:15692/metrics`
- PostgreSQL: `postgres-exporter` sidecar
- Redis: `redis-exporter` sidecar

### Pre-provisioned dashboards

1. **Pipeline Overview** — observation throughput, queue depths, worker rates, error rates
2. **Queue Health** — per-queue depth over time, publish vs deliver rates, consumer lag
3. **Worker Performance** — processing duration histograms, error rate, messages/sec
4. **Database** — connections, query latency p50/p95/p99, table row counts, disk usage
5. **Redis** — memory, hit rate, evictions, connected clients

### Alert rules

- Queue depth > 1000 for > 5 min
- Worker error rate > 5% over 5 min (critical)
- API p99 latency > 2s (warning)
- Postgres connections > 80% of max (warning)

---

## 6. Docker Compose

### Port map (full system)

| Port  | Service                |
| ----- | ---------------------- |
| 3000  | API                    |
| 3001  | WebSocket gateway      |
| 3002  | Dashboard (Next.js)    |
| 3003  | Grafana                |
| 5432  | PostgreSQL             |
| 5672  | RabbitMQ (AMQP)        |
| 6379  | Redis ephemeral        |
| 6380  | Redis auth             |
| 9090  | Prometheus             |
| 15672 | RabbitMQ management UI |

### Dashboard container

Dev mode — mounts source as volume for hot reload. `next dev` with turbopack. Node 20 Alpine. pnpm workspace filter for deps only.

### Config file structure

```
infra/
  prometheus/
    prometheus.yml
  grafana/
    provisioning/
      datasources/
        prometheus.yml
      dashboards/
        dashboards.yml
        pipeline-overview.json
        queue-health.json
        worker-performance.json
        database.json
        redis.json
```

### Startup order

postgres/rabbitmq/redis -> API + pipeline + workers -> dashboard + websocket-gateway -> prometheus -> grafana

---

## 7. Data Layer Changes

### New tables

```sql
CREATE TABLE alerts (
  alert_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type            TEXT NOT NULL,     -- 'score_threshold' | 'new_coordination' | 'campaign_detected'
  severity        TEXT NOT NULL,     -- 'low' | 'medium' | 'high' | 'critical'
  title           TEXT NOT NULL,
  body            TEXT,
  account_id      TEXT,              -- platform_author_id, nullable
  campaign_id     UUID,              -- nullable
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  acknowledged_at TIMESTAMPTZ,
  acknowledged_by UUID,
  dismissed_at    TIMESTAMPTZ,
  dismissed_by    UUID
);

CREATE TABLE account_score_snapshots (
  id                  BIGINT GENERATED ALWAYS AS IDENTITY,
  platform_author_id  TEXT NOT NULL,
  automation_score    REAL NOT NULL,
  coordination_score  REAL NOT NULL,
  computed_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_score_snapshots_author
  ON account_score_snapshots (platform_author_id, computed_at DESC);
```

### Materialized views

```sql
CREATE MATERIALIZED VIEW mv_throughput_hourly AS
SELECT date_trunc('hour', created_at) AS bucket,
       COUNT(*) AS obs_count
FROM observations
WHERE created_at > now() - INTERVAL '24 hours'
GROUP BY 1 ORDER BY 1;

CREATE MATERIALIZED VIEW mv_score_distribution AS
SELECT width_bucket(automation_score, 0, 1, 10) AS bucket,
       COUNT(*) AS count
FROM accounts
WHERE automation_score IS NOT NULL
GROUP BY 1;
```

### Worker changes

- **Alert-publisher worker:** After publishing to `q.alert.push`, also INSERT into `alerts` table.
- **ML ensemble worker:** After updating `accounts.automation_score`, also INSERT into `account_score_snapshots`.
- **API:** New `@nestjs/schedule` cron job to `REFRESH MATERIALIZED VIEW CONCURRENTLY` every 60s.

### Metrics instrumentation

- API: `prom-client` middleware — request counter, duration histogram, custom counters.
- Analysis pipeline: counter per queue processed, duration histogram.
- Python workers: `prometheus_client` counter + histogram, exposed via HTTP sidecar thread on `/metrics`.

---

## Deferred (Post-MVP)

- HyDE natural-language search (needs vector embeddings)
- Export flows (PDF, STIX, CSV, JSON, GraphML, SVG/PNG)
- Enterprise TAXII feed
- Permalink HMAC signing
- Large campaign SVG/PNG server-side fallback (>1000 nodes)
