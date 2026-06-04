# ADR-002: Single-node TimescaleDB (no distributed hypertables)

**Date**: 2026-05-17
**Status**: Accepted
**Deciders**: Dissipate Core Team
**Category**: Technical

## Context

Dissipate's primary database runs TimescaleDB to manage its append-only event log and observations hypertable. These tables will grow to hundreds of millions of rows at scale, driven by continuous ingestion from browser extension contributors submitting pseudonymized feed observations.

The reflexive engineering response to this volume is to plan for distributed hypertables from the start. TimescaleDB has supported distributed hypertables since v2.0, and the documentation describes them as the path to horizontal scale. The natural assumption is that a system expecting billions of rows eventually needs distributed architecture.

Research into TimescaleDB's current product direction (per research 011) revealed a critical finding that contradicts this assumption: **TimescaleDB distributed hypertables are deprecated as of v2.13 (2024)**. The TimescaleDB product team shifted strategy away from built-in distributed hypertables and toward maximising single-node performance through compression, chunk design, and direct compression techniques. The documentation for distributed hypertables now carries an explicit deprecation notice. Building on a deprecated feature would introduce operational debt with no upgrade path.

The single-node performance trajectory further undermines the case for distributed hypertables. Benchmarks from TimescaleDB 2.21 (released 2024–2025) show:

- **Direct-to-Columnstore**: 37x headline figure (per TigerData blog; benchmark the actual improvement on your workload)
- **Continuous aggregates**: 5–35x query speedup for time-bucketed rollup queries
- **Compression**: 33x storage reduction versus plain PostgreSQL
- **Single-node capacity**: 10+ billion rows on commodity hardware without insert degradation

The Cloudflare case study (per research 011) provides a real-world data point: a single TimescaleDB node handling approximately 100K aggregated rows/sec with hourly-to-daily continuous aggregate rollups and 33x compression. Dissipate's MVP and growth-stage ingestion volumes sit well below this ceiling.

When genuine horizontal scale is required — beyond what a single well-tuned node can handle — the correct path in 2024–2026 is **Citus**, a PostgreSQL extension for distributed sharding that is maintained by the same team (Timescale) and is on an active development trajectory. Citus shards by a distribution key (for Dissipate: `platform`), allowing platform-partitioned queries to execute in parallel across shards. Citus is a PostgreSQL extension, making the migration incremental rather than a database replacement.

A critical operational rule applies to both single-node and Citus deployments: **never insert into compressed chunks**. Inserting into a compressed chunk triggers a decompression–recompression cycle that degrades throughput significantly. The `compress_after` policy must be set to at least 2× the chunk interval, ensuring active inserts always land in uncompressed chunks.

The planned chunk intervals for Dissipate are:

- **Events hypertable** (append-only audit log): 1-day chunks
- **Observations hypertable** (the primary ingestion table): 7-day chunks

This means `compress_after` must be at minimum 2 days for events and 14 days for observations.

## Decision

Use **single-node TimescaleDB** with standard (non-distributed) hypertables for all time-series tables. Do not use distributed hypertables; they are deprecated and have no forward upgrade path. When horizontal scale is genuinely required, use **Citus sharding** with `platform` as the distribution key. Never use distributed hypertables for any reason.

The scaling stages are:

- **Stage 1 (MVP)**: Single-node TimescaleDB. 1-day chunks for the event log, 7-day chunks for the observations hypertable. No compression yet (compression adds operational complexity that is not warranted at MVP scale).
- **Stage 2 (Growth)**: Enable compression with `compress_after` set to at least 2× the chunk interval. Add continuous aggregates for all dashboard and reporting queries. Add a read replica for analytics workloads to separate read from write traffic.
- **Stage 3 (Scale)**: Citus sharding by `platform`. Separate analytics cluster. Migration to Qdrant for vector search if embeddings exceed 10M vectors (see ADR-003).

## Consequences

### Positive

- No operational overhead of distributed coordination: no distributed transaction management, no data node provisioning, no cross-node query planning. Single-node TimescaleDB is operationally equivalent to standard PostgreSQL for backup, restore, and monitoring purposes.
- Simpler deployment at every stage: a single database service with a well-understood failure mode. Recovery from failure is a point-in-time restore, not a multi-node consistency repair.
- Single-node capacity is validated at scale. The Cloudflare case study demonstrates ~100K aggregated rows/sec on a single node. Dissipate's ingestion rate will not approach this ceiling for a significant period.
- 33x compression ratio and 5–35x query speedup via continuous aggregates are available on a single node without distributed architecture complexity.
- By avoiding deprecated distributed hypertables, the system is built on a supported code path that will receive continued investment from the Timescale team.

### Negative

- A single node is a vertical bottleneck until Stage 3. If ingestion volume grows faster than anticipated, the window to implement Citus sharding may be compressed.
- Disciplined chunk design is required from the start. The `compress_after` rule (2× chunk interval minimum) must be enforced at the infrastructure level, not left to convention. A misconfigured compression policy will cause write amplification that degrades throughput before the theoretical ceiling is reached.
- Moving from Stage 2 to Stage 3 (Citus) requires schema changes and a migration plan. Citus sharding is incremental but not zero-cost.

### Neutral

- Citus is a PostgreSQL extension maintained by the same Timescale team that maintains TimescaleDB. Migrating to Citus at Stage 3 is an extension addition and schema migration, not a database product replacement. The migration is incremental.
- Continuous aggregates (Stage 2) require careful refresh policy design to avoid refresh lock contention during peak ingestion. This is an operational concern regardless of whether distributed hypertables are used.
