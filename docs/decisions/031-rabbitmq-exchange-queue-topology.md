# ADR-031: RabbitMQ Exchange/Queue Topology

**Date**: 2026-05-19
**Status**: Accepted
**Deciders**: Dissipate Core Team
**Category**: Technical

## Context

ADR-004 selected RabbitMQ as Dissipate's message broker but deferred the specific exchange/queue topology to implementation. The pipeline has grown to 9 exchanges and 18+ queues across ingestion, feature extraction, alerting, and notification delivery. Several binding bugs occurred during development because the topology was undocumented — developers had to trace `assertExchange` and `bindQueue` calls across multiple files to understand message flow.

The topology must serve three distinct routing patterns: (1) fan-out of validated observations to all feature extraction workers simultaneously, (2) topic-based routing for alerts where Shield, Radar, and Push consume from different queues on the same exchange, and (3) sequential pipeline stages where each stage publishes to the next exchange.

Dead-letter handling is critical for a detection pipeline. A message that fails feature extraction should not block the queue or be silently dropped. The pipeline uses a DLQ quarantine pattern: failed messages route to a dedicated `dlq.quarantine` fanout exchange after exhausting retries, collected in a single quarantine queue for manual inspection.

The transactional outbox (ADR-036) introduces an additional requirement: the outbox relay publishes to named exchanges, so exchange names must be stable and centrally defined.

## Decision

All exchanges and queues are declared at startup by the `TopologyModule`. Exchange names and queue names are defined in `@dissipate/queues` (`libs/queues/src/exchanges.ts` and `libs/queues/src/queues.ts`) as frozen constant objects. No other module may declare exchanges or queues.

### Exchange Topology

| Exchange             | Type   | Purpose                                                                         |
| -------------------- | ------ | ------------------------------------------------------------------------------- |
| `ingest.raw`         | topic  | Raw observations from ingestion API                                             |
| `ingest.valid`       | topic  | Validated, deduplicated observations                                            |
| `analysis.fanout`    | fanout | Fans out to dedup + trust scoring simultaneously                                |
| `analysis.ready`     | topic  | Triggers all feature extraction workers in parallel                             |
| `analysis.complete`  | topic  | Feature extraction results for campaign consolidation                           |
| `alerts.trigger`     | topic  | Alert events consumed by Shield (`q.alert.push`) and Radar (`q.radar.evaluate`) |
| `push.deliver`       | topic  | Personalized push notifications from both Shield and Radar workers              |
| `dlq.quarantine`     | fanout | Collects all dead-lettered messages for inspection                              |
| `model.events`       | topic  | Model retraining and update events                                              |
| `dissipate.deletion` | topic  | GDPR cascade deletion events                                                    |
| `analysis.deep`      | topic  | Deep analysis triggers for campaign-level LLM analysis                          |

### Exchange-to-Exchange Binding

`analysis.fanout` binds to `ingest.valid` with routing key `#`. This means every validated observation automatically enters the analysis fan-out without explicit publish calls from the validation stage.

### Queue Naming Convention

All queues follow the pattern `q.<domain>` or `q.<domain>.<subdomain>`. DLQ queues append `.dlq`. Examples: `q.validate`, `q.feature.graph`, `q.alert.push.dlq`.

### Queue Configuration

All primary queues use quorum type for durability. DLQ routing is configured per queue via arguments:

- `x-dead-letter-exchange`: `dlq.quarantine`
- `x-dead-letter-routing-key`: `<queue>.dead`
- `x-message-ttl`: 86,400,000 ms (24 hours)
- `x-delivery-limit`: 3 (message is dead-lettered after 3 delivery attempts)

### Feature Extraction Fan-Out

All feature extraction queues (`q.feature.graph`, `q.feature.temporal`, `q.feature.cognitive`, `q.feature.clip`, `q.feature.stego`, `q.feature.ml_score`) bind to `analysis.ready` with routing key `#`. When deduplication publishes to `analysis.ready`, every feature worker receives a copy of the message and processes it independently.

### Alert and Push Routing

`alerts.trigger` is a topic exchange consumed by two queues: `q.alert.push` (Shield worker) and `q.radar.evaluate` (Radar worker). Both workers process alerts independently and publish personalized notifications to `push.deliver`, which routes to `q.push.deliver` for the push notification delivery worker.

### Graph Sync Priority

Graph sync messages published to `q.graph.sync` (consumed by the data collector) use message priority to ensure network scans initiated by users are processed before background scheduled scans.

## Consequences

### Positive

- Centralized topology declaration in `TopologyModule` eliminates binding bugs caused by mismatched exchange/queue names across files.
- The `@dissipate/queues` library provides compile-time type safety for exchange and queue name references across all TypeScript services.
- Fan-out via `analysis.ready` allows adding new feature extraction workers without modifying existing producers — a new worker binds to the same exchange and receives all messages automatically.
- DLQ quarantine with `x-delivery-limit: 3` prevents poison messages from blocking processing while preserving them for debugging.

### Negative

- The exchange-to-exchange binding (`analysis.fanout` ← `ingest.valid`) is an implicit routing step that is not visible in application code. Developers must understand the topology declaration to trace message flow.
- Python workers reference exchange/queue names as string constants rather than importing from `@dissipate/queues`. Name synchronization between TypeScript and Python is manual.

### Neutral

- Queue names are an internal implementation detail. External systems (extension, dashboard) interact with the HTTP API, not with RabbitMQ directly. Queue renaming is a topology change, not an API change.
