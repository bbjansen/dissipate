# ADR-004: RabbitMQ over Kafka for MVP and Growth Stages

**Date**: 2026-05-17
**Status**: Accepted
**Deciders**: Dissipate Core Team
**Category**: Technical

## Context

Dissipate's server pipeline processes observations through a multi-stage sequence: ingestion → validation → deduplication → trust scoring → feature extraction (graph, temporal, cognitive, CLIP, steganalysis, ML ensemble) → campaign consolidation → alert pushback. Each stage is implemented as an independent consumer, consuming from one or more queues and publishing to the next. The pipeline currently involves 10+ named queues with distinct routing keys, different retry policies, and two consumer runtimes — TypeScript NestJS workers and Python ML workers.

When designing a message infrastructure for an event-intensive detection platform, Kafka is commonly assumed to be the correct choice. The argument is roughly: Kafka handles high throughput, Kafka is battle-tested at scale, therefore use Kafka.

This assumption deserves scrutiny against Dissipate's actual requirements. Dissipate's pipeline is primarily **task dispatch** — each message triggers a discrete unit of work, and the outcome is a side effect (database write, score update, alert). It is not primarily **event streaming** — there is no standing requirement to replay the event log from the beginning, maintain multiple independent consumer group offsets over a shared topic, or sustain append-only partitioned logs that survive indefinitely. The distinction matters because RabbitMQ and Kafka are optimised for different problems, and most of the operational and conceptual overhead of Kafka derives from its streaming semantics, which Dissipate does not need.

The throughput benchmarks from research 011 quantify the tradeoff. RabbitMQ classic queues on a single node deliver approximately 22K messages/second, which comfortably exceeds MVP requirements of under 100K events/day (roughly 1.2 events/second at uniform load, with generous peak headroom). A 3-node RabbitMQ cluster with quorum queues handles growth-stage loads under 5M events/day. RabbitMQ Streams on a 6-broker cluster benchmark at approximately 650K messages/second, sufficient for scale-stage loads under 50M events/day. Kafka on 6 brokers benchmarks at approximately 880K messages/second — marginally higher, but the margin is irrelevant below 50M events/day and comes at the cost of significantly higher operational complexity. Kafka requires ZooKeeper or KRaft, topic partition planning, consumer group offset management, and separate routing logic for the kind of conditional fanout that RabbitMQ handles natively via exchange bindings.

RabbitMQ's exchange/queue/binding model maps directly to Dissipate's pipeline requirements. Topic exchanges route messages by routing key without custom dispatch code. Per-queue dead-letter queue (DLQ) configuration allows different retry behaviours for different stages — a transient failure in the ML feature extraction queue does not affect the deduplication queue. The `nack-with-requeue` mechanism provides fine-grained control over message redelivery within a consumer without requiring a separate retry topic. Quorum queues provide durability guarantees appropriate for a pipeline where losing observations would degrade detection quality. RabbitMQ 4.3 (released April 2026) reduced per-message memory overhead for quorum queues by approximately 50% via a compact packed integer representation, improving the economics of running quorum queues at growth stage.

The NestJS integration story is materially better with RabbitMQ. A thin `RabbitmqService` wrapping `amqplib` directly provides exchange/queue assertion, per-worker consumer channels, prefetch control, and nack-with-requeue handling, while keeping the dependency tree clean and avoiding version-conflict issues introduced by third-party NestJS RabbitMQ wrappers. Python ML workers connect via the `aio-pika` library, which is the de facto async RabbitMQ client for Python.

There is one genuine capability gap: Kafka's log retention and consumer group replay. Kafka retains messages as an immutable ordered log; any consumer can re-read from any offset at any time, enabling reprocessing of historical events when a model or algorithm changes. RabbitMQ does not retain messages after they are acknowledged. This is the canonical argument for choosing Kafka in a detection pipeline.

Dissipate's architecture already addresses this gap through the TimescaleDB immutable event log. Every pseudonymized observation is written to a TimescaleDB hypertable at ingestion before any downstream processing begins. When reprocessing is required — for example, when a new feature extraction model is deployed — the reprocessing job reads from TimescaleDB and re-publishes to the appropriate queue. This is architecturally equivalent to Kafka replay but does not require Kafka's partitioned log infrastructure. The TimescaleDB row is the canonical record; the RabbitMQ message is a transient work item derived from it.

## Decision

Use RabbitMQ as the sole message broker through Stages 1–3, covering MVP through approximately 50M events/day. Scale RabbitMQ configuration progressively through three sub-stages rather than switching brokers. Evaluate Kafka and Redpanda only at Stage 4, when sustained throughput exceeds 50M events/day. Even at Stage 4, retain RabbitMQ for complex routing and task dispatch; evaluate Kafka only for the specific high-throughput streaming paths where its log-replay semantics provide additional value.

The four scaling stages are:

| Stage          | Volume            | Configuration                                             |
| -------------- | ----------------- | --------------------------------------------------------- |
| 1 (MVP)        | < 100K events/day | Single RabbitMQ node, classic queues                      |
| 2 (Growth)     | < 5M events/day   | 3-node cluster, quorum queues                             |
| 3 (Scale)      | < 50M events/day  | RabbitMQ Streams for high-throughput paths                |
| 4 (Hyperscale) | > 50M events/day  | Evaluate Kafka for streaming; retain RabbitMQ for routing |

Use a custom `RabbitmqService` (wrapping `amqplib` directly) for connection management, exchange/queue topology, publisher channel, and consumer channel factory in all NestJS workers. Workers implement `OnModuleInit` to start consuming with per-channel prefetch. Use `aio-pika` for Python ML workers.

## Consequences

### Positive

- RabbitMQ's topic exchange routing, per-queue DLQ configuration, and nack-with-requeue control map directly to the pipeline's 10+ queue topology without custom routing code.
- The single-node MVP configuration is operationally simple: one process, no distributed coordination, no partition planning, no consumer group offset management.
- The custom `RabbitmqService` (wrapping `amqplib`) keeps the dependency tree clean, avoids peer-dependency version conflicts, and provides the same queue/exchange binding and prefetch control without third-party wrappers.
- RabbitMQ 4.3 quorum queue memory reduction (~50% per-message overhead) makes the Stage 2 cluster configuration more economical than it would have been under earlier versions.
- Operational familiarity with a single broker across all three pre-hyperscale stages reduces cognitive overhead and onboarding cost for new contributors.

### Negative

- Kafka's log-replay capability — re-reading historical events from any offset — is not available natively. Reprocessing historical observations requires reading from the TimescaleDB event log and re-publishing to RabbitMQ queues. This path must be explicitly implemented and tested.
- RabbitMQ does not support consumer group semantics; partitioned parallel consumption across a single logical stream requires manually partitioned queues or consistent hashing exchange plugins.
- Deep queues degrade RabbitMQ throughput; the pipeline must implement backpressure (prefetch limits, publisher confirms) and monitoring for queue depth to catch congestion before it compounds.

### Neutral

- The TimescaleDB immutable event log already provides the replay capability that is Kafka's primary architectural advantage in this context. The absence of Kafka log retention is not a capability gap; it is a gap that the existing architecture addresses through a different mechanism.
- Stage 4 evaluation of Kafka is deferred, not precluded. If sustained volume exceeds 50M events/day, Kafka's streaming semantics become worth the operational cost. The decision is structured to avoid premature adoption, not to exclude Kafka permanently.
