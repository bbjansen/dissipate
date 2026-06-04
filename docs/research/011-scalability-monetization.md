# 011 — Scalability Patterns & Monetization Model

**Date**: 2026-05-17
**Status**: Active
**Tags**: `scalability`, `monetization`, `TimescaleDB`, `RabbitMQ`, `sync`, `privacy-analytics`

---

## Context

Research on scaling the dual pipeline architecture, sync patterns for local-first clients, and freemium monetization models for threat intelligence platforms.

## 1. TimescaleDB Scaling

### Key Finding

**TimescaleDB distributed hypertables are deprecated as of v2.13.** Single-node TimescaleDB benchmarks to 10+ billion rows on commodity hardware without insert degradation. Horizontal sharding via Citus is the correct path for Scale stage, not distributed hypertables.

### Multi-node is deprecated

TimescaleDB distributed hypertables are being phased out as of v2.13. The product direction shifted to optimizing **single-node performance** through compression and chunk design. Single-node TimescaleDB benchmarks to **10+ billion rows** on commodity hardware without insert degradation.

### Performance Benchmarks

| Technique                         | Impact                                                                                                                             |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Batch INSERT → COPY               | **5x** write throughput improvement                                                                                                |
| Direct-to-Columnstore (2024-2025) | **37x** headline figure from TigerData blog; body claims much larger figures — treat as indicative, benchmark on your own workload |
| Continuous aggregates             | Pre-computed rollups, 5-35x query speedup                                                                                          |
| Compression                       | **33x** storage reduction vs plain PostgreSQL                                                                                      |

### Scaling Strategy for Dissipate

```
Stage 1 (MVP):          Single-node TimescaleDB, 1-day chunks
Stage 2 (Growth):       Add compression (compress_after: 2 chunk intervals)
                        Continuous aggregates for dashboard queries
                        Read replicas for analytics
Stage 3 (Scale):        Citus for horizontal sharding (distribution key: platform)
                        Separate analytics cluster
                        Qdrant for vector search (>10M embeddings)
```

### Critical Rule

Never insert into compressed chunks — triggers decompression-recompression cycle. Set `compress_after` to at least 2x chunk interval so active writes always hit uncompressed chunks.

### Case Study: Cloudflare

- TimescaleDB as aggregation layer on raw logs
- ~100K aggregated rows/sec ingestion
- Hourly aggregates → daily/monthly via continuous aggregates
- 5-35x query speedups, 33x storage compression

## 2. RabbitMQ Scaling

### Key Finding

**RabbitMQ is the correct choice for Dissipate's MVP and growth stages.** Classic queues suffice at <100K events/day; quorum queues provide HA at growth scale; RabbitMQ Streams unlock ~650K msg/sec without switching brokers. Kafka/Redpanda only becomes relevant above 50M events/day — keep RabbitMQ for complex routing and task dispatch even then.

### Throughput Benchmarks (2024-2026)

| Configuration                              | Throughput        |
| ------------------------------------------ | ----------------- |
| RabbitMQ classic queues (single node)      | ~22K msg/sec      |
| RabbitMQ quorum queues (single node)       | ~14K msg/sec      |
| RabbitMQ classic queues (6-broker cluster) | ~52K msg/sec      |
| **RabbitMQ Streams (6-broker)**            | **~650K msg/sec** |
| Kafka (6-broker)                           | ~880K msg/sec     |

### Scaling Strategy for Dissipate

```
Stage 1 (MVP, <100K events/day):     Single RabbitMQ node, classic queues
Stage 2 (<5M events/day):            RabbitMQ cluster (3 nodes), quorum queues
Stage 3 (<50M events/day):           RabbitMQ Streams for high-throughput paths
Stage 4 (>50M events/day):           Evaluate Kafka/Redpanda for event streaming
                                     Keep RabbitMQ for complex routing/task dispatch
```

### Critical Rules

- Queues are single-threaded — use as many queues as cores for horizontal scale
- Never share connections between publishers and consumers (backpressure stalls)
- RabbitMQ is a broker, not a store — deep queues kill throughput
- RabbitMQ 4.1.0 (Apr 2024): improved quorum queue throughput and CPU; native streams matured
- RabbitMQ 4.3 (Apr 2026): per-message memory overhead for quorum queues reduced ~50% via compact integer representation

## 3. Sync Architecture at Scale

### Key Finding

**CRDTs at millions-of-clients scale is unproven.** No published papers demonstrate CRDT sync at millions-of-clients scale with a central server. Switch to server-authoritative model at >100K syncing users as CRDT metadata grows unboundedly with unique writers.

### CRDTs at millions-of-clients scale

No published papers demonstrate CRDT sync at millions-of-clients scale with a central server.

### Practical Architecture

Fan-out model:

1. Clients compute deltas since last sync point
2. Deltas sent to central server (relay, not conflict resolver)
3. Server stores latest merged state
4. Clients pull deltas since their last sync point

### cr-sqlite Evolution

- Successor: **SQLite Sync** — adds CRDT replication to ordinary SQLite tables
- Two conflict resolution modes: cell-level LWW, block-level LWW
- **Turso** now offers bidirectional offline sync with built-in conflict detection (late 2025)

### Bandwidth Optimization

- Delta-state CRDTs: send only incremental changes via version vectors
- Property-level (column-level) causality tracking: different columns of same row merge without overwrite
- Critical for mobile/cellular clients

### Dissipate Sync Strategy

```
Tier 2 Sync:
  1. Extension tracks local changes via version vector
  2. Delta sync to server every N minutes (configurable)
  3. Server merges via LWW at cell level
  4. Server pushes back: updated scores, campaign alerts, model weights
  5. Conflict resolution: server wins for scores, client wins for preferences

Scale concern:
  - CRDT metadata grows with unique writers (garbage collection needed)
  - For >100K syncing users: switch to server-authoritative model
    with client-side optimistic updates
```

## 4. Monetization Model

### Key Finding

**The VirusTotal API key pattern is the optimal monetization model for Dissipate.** Free tier drives install volume and data collection; paid tiers gate advanced analytics and higher rate limits; enterprise contracts (quote-based) generate the majority of revenue. Free-to-paid conversion targets 2-5%; most revenue comes from the enterprise tier, not individual subscriptions.

### VirusTotal — Most Directly Applicable Model

- Free tier: 500 requests/day, 4 req/min with public API key
- **Browser extension uses the same API key** — free users get same rate limits
- Premium/Enterprise: advanced search, retrohunting, private scanning, higher quotas
- Enterprise pricing: quote-based (not published)

### Extension License Key Pattern

```
Free API key (on signup):
  • 1,000 API calls/day
  • Basic bot scores
  • 30-day history
  • Rate: 1 req/sec

Pro license key ($X/month):
  • 50,000 API calls/day
  • Advanced analytics endpoints
  • 1-year history
  • Rate: 10 req/sec
  • WebSocket real-time channel

Analyst license key ($XX/month):
  • 500,000 API calls/day
  • Global dashboard endpoints
  • Full history
  • Rate: 50 req/sec
  • Campaign/graph/timeline APIs
  • Export APIs

Enterprise (custom):
  • Unlimited
  • Dedicated endpoints
  • SLA
  • STIX/TAXII feeds
```

### Conversion Funnel

```
Install extension (Tier 1, no account) → free value, zero friction
    │
    ▼ User wants global intelligence
Create account (Tier 2 free, API key issued) → basic global features
    │
    ▼ User hits rate limits or wants advanced features
Upgrade to Pro (license key) → advanced personal analytics
    │
    ▼ Researcher/analyst needs institutional access
Upgrade to Analyst → global dashboard, campaign explorer
    │
    ▼ Organization needs dedicated feeds
Enterprise contract → custom pricing, SLA, on-premise
```

### Industry Benchmarks

- Free-to-paid conversion: typically 2-5% for data platforms
- Pricing: Starter $49/mo for 50K calls, Professional $199/mo for 500K
- Recorded Future: $50K-$500K+/year for enterprise CTI
- Most revenue from enterprise tier, not individual subscriptions

## 5. Privacy-Preserving Analytics for Monetization

### Key Finding

**Aggregate campaign intelligence is commercially valuable without requiring individual-level data.** Enterprise buyers pay for segment-level trends and campaign patterns, not individual tracking. Using DP epsilon 1-5 and k≥50 aggregation thresholds, Dissipate can publish commercially meaningful intelligence that is legally defensible under GDPR and NIS2 — and that proof of privacy compliance itself builds customer trust.

### Key Insight

**The commercially valuable unit is the aggregate trend, not the individual data point.** Enterprise buyers purchase market intelligence (segment-level behavior, category trends, campaign patterns) not individual tracking.

### Aggregation Thresholds

| Group size     | Privacy                          | Commercial value        |
| -------------- | -------------------------------- | ----------------------- |
| k < 10         | Re-identification risk           | Not publishable         |
| k = 10-50      | Moderate risk                    | Limited value           |
| **k = 50-100** | **Low risk, legally defensible** | **Commercially useful** |
| k > 100        | Minimal risk                     | Strong value            |

### Epsilon Budgets (NIST SP 800-226)

| Epsilon | Privacy level | Use case                               |
| ------- | ------------- | -------------------------------------- |
| < 1     | Conservative  | Highly sensitive data                  |
| 1-5     | Standard      | Data publication, commercial analytics |
| 5-10    | Relaxed       | Internal analytics, low-sensitivity    |

### What Enterprise Buyers Want (monetizable without individual data)

- "12 coordinated campaigns detected targeting immigration narrative this week"
- "Account clusters in region X increased 340% in 30 days"
- "Cross-platform coordination between X and Telegram up 200% pre-election"
- "Top 5 narratives amplified by inauthentic accounts this month"

All of these are aggregate insights derivable from pseudonymized data without exposing any individual user's feed or browsing patterns.

### Case Study: European Retailer

- 12% accuracy loss after migrating to privacy-preserving analytics
- Gained: GDPR compliance, resolved 47 data requests without audit delays
- Customer retention improved 8% (trust dividend)

## Sources

- [Cloudflare TimescaleDB Case Study](https://blog.cloudflare.com/timescaledb-art/)
- [TimescaleDB Performance Optimization](https://timescaledb.org/timescaledb-performance-optimization-guide-for-high-volume-time-series-workloads/)
- [TimescaleDB 2.21 Direct-to-Columnstore](https://www.tigerdata.com/blog/speed-without-sacrifice-37x-faster-high-performance-ingestion-42x-faster-deletes-improved-cagg-updates-timescaledb-2-21)
- [Citus Sharding Guide](https://oneuptime.com/blog/post/2026-01-24-postgresql-citus-sharding/view)
- [Distributed Hypertables Deprecation](https://docs.timescale.com/timescaledb/latest/how-to-guides/distributed-hypertables/about-distributed-hypertables/)
- [RabbitMQ vs Kafka 2026 Benchmarks](https://tech-insider.org/rabbitmq-vs-kafka-2026/)
- [RabbitMQ at Scale](https://medium.com/@har.avetisyan2002/rabbitmq-at-scale-what-i-wish-everyone-knew-e29b930b66a3)
- [SQLite Sync (cr-sqlite successor)](https://www.sqlite.ai/sqlite-sync)
- [VirusTotal API](https://docs.virustotal.com/reference/public-vs-premium-api)
- [VT4Browsers Extension](https://docs.virustotal.com/docs/browser-extensions)
- [Recorded Future Pricing](https://www.recordedfuture.com/pricing)
- [NIST SP 800-226](https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-226.pdf)
- [API Monetization Strategies](https://zuplo.com/blog/2025/03/11/unlocking-api-revenue)
