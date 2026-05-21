# ADR-036: Transactional Outbox Pattern

**Date**: 2026-05-19
**Status**: Accepted
**Deciders**: Dissipate Core Team
**Category**: Technical

## Context

Dissipate's observation ingestion path must perform two operations atomically: (1) write the observation and its associated event to PostgreSQL, and (2) publish a message to RabbitMQ to trigger downstream processing (deduplication, trust scoring, feature extraction). If the database write succeeds but the RabbitMQ publish fails — due to a broker outage, network partition, or process crash between the two operations — the observation is stored but never processed. The detection pipeline silently loses data.

The naive approach (write to Postgres, then publish to RabbitMQ) has no atomicity guarantee because two distinct systems are involved. Distributed transactions (two-phase commit) across Postgres and RabbitMQ are not practically supported and introduce unacceptable latency and operational complexity.

Three alternative patterns address this:

**Change Data Capture (CDC) via Debezium**: A Debezium connector tails the Postgres WAL and publishes change events to a message broker. This is operationally complex: it requires a Debezium cluster, a Kafka Connect instance (Debezium's primary deployment model), WAL configuration for logical replication, and schema registry management. The operational overhead is disproportionate for Dissipate's current scale.

**Listen/Notify**: Postgres `LISTEN/NOTIFY` channels can trigger external consumers on row insert. However, `NOTIFY` payloads are limited to 8KB, are not durable (lost if no listener is connected), and provide no delivery guarantee.

**Transactional Outbox**: Write the observation, the event, and an outbox row in a single Postgres transaction. A polling relay reads unsent outbox rows and publishes them to RabbitMQ. This provides at-least-once delivery using only Postgres and application code — no additional infrastructure.

## Decision

Use the transactional outbox pattern for all observation ingestion writes. The outbox table is defined in `infrastructure/database/schema/outbox.schema.ts`.

### Atomic Write

The ingestion service (`observation.ingestion.ts`) writes three rows in a single Postgres transaction:

1. The observation row (to `observations` or the appropriate hypertable)
2. The event row (to `events`, the append-only event log)
3. The outbox row (to `outbox`, containing `exchange`, `routing_key`, and `payload`)

If any of the three inserts fails, the entire transaction rolls back. No partial state is possible.

### Polling Relay

The `OutboxPublisherJob` polls the outbox table every 5 seconds (configurable via `OUTBOX_POLL_INTERVAL_MS`, default 5000ms). For each unsent row, it publishes the payload to the specified exchange and routing key, then marks the row as sent. If the publish fails, the row remains unsent and is retried on the next poll cycle.

The maximum number of publish attempts per row is configurable (`OUTBOX_MAX_ATTEMPTS`, default 5). After exhausting attempts, the row is marked as failed for manual inspection.

### Delivery Guarantee

The pattern provides **at-least-once** delivery. If the relay publishes a message to RabbitMQ but crashes before marking the outbox row as sent, the next poll cycle will re-publish the same message. Downstream consumers must be idempotent — processing the same observation twice must produce the same result as processing it once. The deduplication worker (`q.dedup`) enforces this at the pipeline level via content-hash-based deduplication.

### Why Not CDC/Debezium

CDC via Debezium would provide the same delivery guarantee with lower latency (WAL tailing is near-real-time vs. 5-second polling). However, Debezium requires:

- A Kafka Connect cluster (or standalone connector) to run the Debezium Postgres connector
- Kafka as an intermediate transport (Debezium's native output target)
- WAL configuration for logical replication slots, which consume server resources proportional to the rate of change
- Schema registry management for Avro/JSON schema evolution

This infrastructure is appropriate at scale but disproportionate for Dissipate's current volume. The transactional outbox achieves the same atomicity guarantee with zero additional infrastructure beyond the existing Postgres database.

## Consequences

### Positive

- Observation writes and message publishing are guaranteed to be atomic. A broker outage does not cause data loss — observations accumulate in the outbox and are published when the broker recovers.
- The pattern requires no additional infrastructure. The outbox table lives in the existing Postgres database; the polling relay is a scheduled job in the existing API process.
- At-least-once delivery is the correct guarantee for a detection pipeline where missing an observation degrades detection quality but processing a duplicate is harmless (idempotent deduplication handles it).

### Negative

- The 5-second polling interval introduces up to 5 seconds of latency between observation ingestion and downstream processing. This is acceptable for a batch-oriented detection pipeline but would not be suitable for real-time use cases.
- The outbox table grows continuously. Without pruning, it will consume unbounded storage. A retention policy (delete sent rows older than 24 hours) must be implemented and maintained.
- Polling under zero load (no new outbox rows) wastes a database query every 5 seconds. The cost is negligible for a single poller but would compound if multiple instances poll concurrently without coordination.

### Neutral

- Migration to CDC/Debezium is possible in the future without changing the application write path. The outbox table insert would remain; only the relay mechanism would change from polling to WAL tailing. The decision is structured to allow this evolution without requiring a rewrite.
- The outbox schema stores the exchange name and routing key alongside the payload, allowing the relay to publish to any exchange without hardcoding routing logic.
