# ADR-019: Observability & Monitoring Strategy

**Date**: 2026-05-17
**Status**: Accepted
**Deciders**: Dissipate Core Team
**Category**: Technical

## Context

Dissipate spans three runtimes (TypeScript NestJS services, Python ML workers, Python GPU workers), two message transports (RabbitMQ, Socket.IO), three primary data stores (PostgreSQL/TimescaleDB, Redis, pgvector), and a browser extension. Without a unified observability strategy, each component develops its own monitoring primitives: NestJS might use Winston metrics, Python workers might use statsd, and the extension might log to the browser console. The result is monitoring silos: diagnosing a pipeline stall requires correlating data from four different sources with different schemas, different time resolutions, and no shared trace context.

The three components with the highest operational importance for Dissipate's value proposition are:

1. **RabbitMQ queue depth** — the primary backpressure signal for the detection pipeline. If any queue grows unbounded, observations are not being processed, which means trust scores and campaign alerts are stale. Queue depth above a threshold signals either a worker failure, a throughput spike, or a bug in a consumer. It is the earliest and most actionable signal for pipeline health.

2. **Trust score distribution** — an adversarial signal. A sudden shift in the population-wide trust score distribution (e.g., a spike in scores clustered near 0.9) may indicate a coordinated Sybil attack attempting to establish high-trust collector identities before pivoting to data poisoning. Normal distribution changes are gradual; sudden shifts at any percentile boundary are anomalous.

3. **WebSocket connection count** — the capacity signal for the score pushback gateway. Each NestJS WebSocket pod handles up to 10,000 active connections before the HPA scales out a new pod (design spec §14.2). Tracking active connections per pod and total connections across the cluster is the input to that scaling decision.

**Instrumentation runtime fragmentation without OTEL**: if TypeScript workers use the NestJS OpenTelemetry SDK and Python workers use the OpenTelemetry Python SDK, both emitting OTLP to the same collector, traces can be correlated across the language boundary via propagated trace context. If instead TypeScript uses a NestJS-specific monitoring library (e.g., `nest-prometheus`) and Python uses `prometheus_client` directly, there is no trace layer at all — only metrics, and those metrics cannot be correlated to individual request flows. Diagnosing a latency spike in p99 pipeline processing time requires identifying which stage introduced the latency, which requires per-stage timing with a shared request identifier. Metrics alone cannot provide this; distributed tracing can.

**Vendor lock-in risk**: instrumenting NestJS services with Datadog's SDK, for example, makes Datadog a hard dependency. Migrating to a different backend requires re-instrumenting every service. OpenTelemetry is a CNCF specification with stable SDKs for TypeScript and Python; it decouples instrumentation from backend. The OTEL Collector acts as a fan-out: a single OTLP export from each service can be routed to Prometheus (metrics), Jaeger or Grafana Tempo (traces), and Grafana Loki (logs) simultaneously, without changes to service code.

**Key signals by domain**:

_Pipeline health_: RabbitMQ queue depth per named queue (`q.validate`, `q.dedup`, `q.feature.*`, `q.campaign`, `q.alert.push`, all DLQs), message processing latency by worker type at p50/p95/p99, DLQ message count (any non-zero DLQ count indicates at least one message has exhausted retries), worker consumer prefetch utilization (ratio of in-flight messages to prefetch limit, indicating whether workers are saturated).

_Detection quality_: campaign detection rate per 24-hour window, analyst confirm/retract ratio per campaign (a high retract rate indicates the ML ensemble is generating false positives; a threshold breach on this ratio signals model quality degradation requiring investigation), continuous evaluation F1 score from the evaluation framework (design spec §12), selector failure rate per platform in the browser extension (drives the self-healing selector update mechanism).

_Trust system health_: trust score distribution histogram across all active collectors (buckets at 0–0.2, 0.2–0.4, 0.4–0.6, 0.6–0.8, 0.8–1.0), quarantine rate (observations quarantined per hour due to trust below threshold), Sybil flag rate (collectors flagged by the Sybil defense layer per hour), device fingerprint anomaly rate (API keys seen from more than one device fingerprint, per §15.9 of the design spec).

_Infrastructure_: TimescaleDB chunk size per hypertable and chunk count (input to retention policy automation), pgvector index build time (HNSW index rebuilds are expensive; tracking duration prevents surprise latency spikes post-index-rebuild), Redis memory usage (adapter-only use with no TTL means Socket.IO adapter channels must be monitored to detect leaks from disconnected clients not cleaning up rooms), API pod CPU and memory by namespace, GPU worker GPU utilization and memory.

_Extension health_: sync success rate (proportion of observations that reach the ingestion API without error), selector failure rate per platform (a rising failure rate for a platform indicates the platform has changed its DOM structure), LLM enrichment call success rate for BYO key users (extension-side, reported via telemetry with user consent).

**Alerting philosophy**: not all signals that deviate from normal require paging. Paging on every anomaly produces alert fatigue; paging on nothing produces delayed incident response. The distinction is between signals where human intervention is required immediately (pipeline stalls, auth failures at scale) and signals where investigation is required but delay is acceptable (model quality degradation, infrastructure growth trends).

## Decision

Adopt OpenTelemetry (OTEL) as the single instrumentation standard across all Dissipate components. No component-specific monitoring libraries are added; all metrics, traces, and logs flow through the OTEL pipeline.

### OTEL SDK Setup

**NestJS services** (API gateway, ingestion workers, WebSocket gateway, validation/dedup/feature workers): use `@opentelemetry/sdk-node` with the `@opentelemetry/auto-instrumentations-node` package. Auto-instrumentation covers HTTP, NestJS routing, PostgreSQL (via `pg`), Redis (via `ioredis`), and RabbitMQ (via `amqplib`) without manual span creation for standard I/O. Custom spans are added manually for pipeline stage transitions, trust score computation, and campaign consolidation events.

**Python ML and GPU workers**: use the `opentelemetry-sdk` Python package with `opentelemetry-instrumentation-aio-pika` for RabbitMQ consumers. Custom spans wrap model inference calls, embedding generation, and CLIP/steganalysis inference on GPU workers. Each worker emits OTLP to the OTEL Collector sidecar.

**OTEL Collector**: deployed as a Kubernetes DaemonSet or sidecar. Receives OTLP (gRPC, port 4317) from all services. Pipelines:

- Metrics → Prometheus remote write endpoint.
- Traces → Jaeger (MVP) or Grafana Tempo (when trace volume requires scalable storage). Both expose OTLP-native ingestion.
- Logs → Grafana Loki via the `loki` exporter. Log records include `trace_id` and `span_id` attributes set by the OTEL SDK, enabling log-to-trace correlation in Grafana.

### Log Format

All components emit structured JSON logs. Minimum required fields per log record:

```json
{
  "timestamp": "2026-05-17T14:30:00.000Z",
  "level": "info",
  "service": "ingestion-worker",
  "trace_id": "4bf92f3577b34da6a3ce929d0e0e4736",
  "span_id": "00f067aa0ba902b7",
  "collector_id": "uuid-if-applicable",
  "message": "observation accepted",
  "platform": "x_twitter",
  "queue": "q.validate"
}
```

`collector_id` is included only where the log context is scoped to a specific collector (ingestion, trust scoring). It is omitted from logs where inclusion would create unnecessary correlation surface. `trace_id` and `span_id` are set automatically by the OTEL SDK log bridge; no manual injection is required in application code.

NestJS logging uses `@opentelemetry/winston-transport` to attach the active span context to each Winston log record. Python workers use `opentelemetry.sdk._logs` with the standard logging integration.

### Prometheus Scrape Configuration

The OTEL Collector exposes a Prometheus-compatible scrape endpoint. Prometheus scrapes the Collector; services do not expose individual `/metrics` endpoints. This simplifies service networking (no per-pod scrape configuration) and allows the Collector to apply metric transformations (aggregation, filtering) before Prometheus ingests them.

Key metric names (OTEL semantic conventions where applicable):

| Signal                        | Metric name                          | Labels                                                                                                                                                                                                                                                                                        |
| ----------------------------- | ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RabbitMQ queue depth          | `rabbitmq_queue_messages`            | `queue`, `vhost`                                                                                                                                                                                                                                                                              |
| RabbitMQ DLQ depth            | `rabbitmq_queue_messages`            | `queue` (DLQ names)                                                                                                                                                                                                                                                                           |
| Worker processing latency     | `worker_processing_duration_seconds` | `worker_type`, `queue`, `le` (histogram)                                                                                                                                                                                                                                                      |
| Campaign detection rate       | `campaign_detections_total`          | `platform`, `confidence_band`                                                                                                                                                                                                                                                                 |
| Analyst confirm/retract ratio | `analyst_feedback_total`             | `action` (`confirm`, `retract`) — captures Guardian `confirm` and `retract` decisions sourced from the `guardian_votes` audit trail; explicitly excludes `abstained` and `escalated` decisions (which have separate metrics); source: `guardian_votes.decision IN ('confirmed', 'retracted')` |
| Trust score distribution      | `collector_trust_score_bucket`       | `le` (histogram buckets)                                                                                                                                                                                                                                                                      |
| Quarantine rate               | `observations_quarantined_total`     | `reason`                                                                                                                                                                                                                                                                                      |
| Sybil flags                   | `sybil_flags_total`                  | `detection_method`                                                                                                                                                                                                                                                                            |
| WebSocket connections         | `websocket_active_connections`       | `pod`, `tier`                                                                                                                                                                                                                                                                                 |
| API request latency           | `http_server_duration_milliseconds`  | `http_route`, `http_method`, `http_status_code`                                                                                                                                                                                                                                               |
| Redis memory                  | `redis_memory_used_bytes`            | `instance`                                                                                                                                                                                                                                                                                    |
| Selector failure rate         | `extension_selector_failures_total`  | `platform`, `selector_version`                                                                                                                                                                                                                                                                |

**Guardian Governance metrics:**

| Signal                     | Metric name                        | Type    | Labels                                                                                  |
| -------------------------- | ---------------------------------- | ------- | --------------------------------------------------------------------------------------- |
| Guardian recusal events    | `guardian_recusal_total`           | counter | `campaign_id` (recusal events triggered by conflict-of-interest check)                  |
| Guardian panel diversity   | `guardian_panel_diversity_score`   | gauge   | `campaign_id` (diversity entropy of the review panel; alert if < 0.4 threshold)         |
| Guardian escalations       | `guardian_escalation_total`        | counter | `resolution` (`staff_arbitration` \| `auto_resolved`) (tracks escalation rate to staff) |
| Guardian quorum exhaustion | `guardian_quorum_exhaustion_total` | counter | — (tracks campaigns where recusal left insufficient active Guardians for quorum)        |

### Grafana Dashboard Naming Convention

Dashboards are organized under a `Dissipate /` folder prefix in Grafana. Dashboard names follow the pattern `Dissipate / <Domain> / <Subdomain>`:

- `Dissipate / Pipeline / Queue Health` — queue depths, DLQ counts, worker latency
- `Dissipate / Pipeline / Worker Throughput` — messages processed per second per worker type
- `Dissipate / Detection / Campaign Signals` — detection rate, analyst feedback ratio, F1 score trend
- `Dissipate / Trust / Score Distribution` — trust score histograms, quarantine rate, Sybil flags
- `Dissipate / Infrastructure / Database` — TimescaleDB chunk metrics, pgvector index build times
- `Dissipate / Infrastructure / Redis` — memory usage, key count, eviction rate
- `Dissipate / Infrastructure / WebSocket` — active connections per pod, connection rate, disconnection rate
- `Dissipate / Extension / Health` — sync success rate, selector failure rate by platform

Dashboards are provisioned as code (Grafana JSON model in the repository under `infra/monitoring/dashboards/`). Changes to dashboards are made in the repository, not in the Grafana UI, to maintain version control.

### Alerting Thresholds and Routing

**Page on-call (PagerDuty)**:

| Condition                | Threshold                            | Rationale                                                                |
| ------------------------ | ------------------------------------ | ------------------------------------------------------------------------ |
| Any RabbitMQ queue depth | > 10,000 messages for > 5 minutes    | Pipeline stall; observations not processing                              |
| Any DLQ depth            | > 0 for > 10 minutes                 | At least one message has exhausted retries; manual intervention required |
| API gateway error rate   | > 5% of requests over 2 minutes      | Service degradation affecting collectors                                 |
| WebSocket gateway memory | > 80% per pod                        | Risk of OOM before HPA scales                                            |
| Auth service error rate  | > 1% of auth requests over 2 minutes | Potential auth infrastructure failure                                    |

**Create ticket (email/issue tracker)**:

| Condition                                | Threshold                                       | Rationale                                         |
| ---------------------------------------- | ----------------------------------------------- | ------------------------------------------------- |
| Analyst retract ratio                    | > 20% of analyst feedback actions over 24 hours | Model quality degradation; investigation required |
| Collector trust score distribution shift | p95 moves by > 0.15 in 1 hour                   | Potential Sybil attack in progress                |
| Selector failure rate per platform       | > 10% of extension syncs over 1 hour            | Platform DOM change; selector update required     |
| TimescaleDB chunk count                  | > 500 chunks per hypertable                     | Retention policy may need tuning                  |
| Redis memory                             | > 60% of configured limit                       | Growth trend requiring capacity review            |
| Evaluation F1 score                      | Drops > 0.05 from 7-day baseline                | Model performance degradation                     |

### Trace Context Propagation Across RabbitMQ

Distributed traces span TypeScript NestJS producers and Python ML worker consumers via W3C TraceContext propagation headers embedded in RabbitMQ message headers. When a NestJS worker publishes a message, the OTEL `amqplib` instrumentation automatically injects the current trace context into `x-trace-id` and `x-traceparent` AMQP message headers. The Python `opentelemetry-instrumentation-aio-pika` consumer extracts these headers and re-establishes the trace context, linking the consumer span to the producer span as a child. This produces a single distributed trace spanning the full pipeline from ingestion through ML feature extraction, visible as a single waterfall in Jaeger or Grafana Tempo.

## Consequences

### Positive

- Single pane of glass: all metrics, traces, and logs flow into the same Grafana instance. Investigating a pipeline latency spike starts with a queue depth metric, links to a trace showing which worker stage introduced the latency, and links from the trace to structured logs for the specific message that caused it. No context-switching between monitoring tools.
- Vendor neutrality: the OTEL SDK is the only instrumentation dependency in service code. The backend (Prometheus, Jaeger/Tempo, Loki) can be replaced or supplemented without modifying a single line of application code. Switching from Jaeger to Grafana Tempo, for example, is a Collector pipeline configuration change.
- Distributed tracing across TypeScript and Python workers provides the only reliable mechanism for attributing end-to-end pipeline latency to individual processing stages. Without this, p99 latency improvements are guesswork.
- Structured JSON logs with embedded `trace_id` and `span_id` allow Grafana Loki to correlate log lines to the trace that produced them. Analyst investigation of a specific alert or anomaly can follow the full chain from metric to trace to log without manual correlation.
- Dashboard-as-code (Grafana JSON provisioning) ensures monitoring configuration is version-controlled alongside application code. Dashboard drift — where the deployed dashboard diverges from what the team believes it contains — is eliminated.
- Alerting thresholds are segmented by operational urgency: pipeline stalls page immediately; model quality degradation creates a ticket. This prevents alert fatigue while ensuring no material signal goes unobserved.

### Negative

- The OTEL SDK adds initialization overhead to each service process. The `@opentelemetry/auto-instrumentations-node` package, when loaded, patches multiple Node.js built-in modules and third-party libraries. On cold start (e.g., after a Kubernetes pod restart), this adds approximately 200–500 ms of instrumentation initialization before the service accepts traffic. For the ingestion API, which has a readiness probe, this is absorbed by the probe delay. For the WebSocket gateway, this contributes to reconnection latency after a pod restart.
- The OTEL Collector is a required sidecar (or DaemonSet pod) in every namespace. It is an additional component to operate, monitor, and version. A Collector crash silently drops telemetry for all services on that node until the Collector restarts. The Collector itself must be monitored (the OTEL Collector exposes its own internal Prometheus metrics for this purpose).
- Grafana Loki at scale requires careful log volume management. Structured JSON logs from 10+ NestJS pods and multiple Python workers can produce significant log volume. Log retention policies and sampling strategies must be defined before production launch to avoid unbounded Loki storage growth.
- The pgvector index build time metric requires a custom instrumentation point: TimescaleDB and pgvector do not natively emit OTEL signals. A lightweight PostgreSQL monitoring query must be scheduled (e.g., via a metrics exporter sidecar querying `pg_stat_progress_create_index`) to surface this signal.

### Neutral

- Distributed tracing across TypeScript and Python workers requires that all message-producing code propagates trace context into RabbitMQ message headers, and that all consuming code extracts it. If a new worker is added that does not implement context propagation (e.g., a new Python worker using `pika` rather than `aio-pika`), that worker's spans will appear as unlinked orphan traces rather than as part of the pipeline trace. All new workers must include OTEL instrumentation as part of the definition-of-done for the implementation.
- The distinction between Jaeger (MVP) and Grafana Tempo (scale) is a backend configuration change, not an application change. The decision point is when trace volume exceeds Jaeger's single-node storage capacity. Both backends accept OTLP natively, so the migration is a Collector pipeline update with no service restarts required.
- Evaluation F1 score is emitted as a metric by the evaluation framework (design spec §12) on each evaluation run. The alerting threshold (> 0.05 drop from 7-day baseline) requires a Prometheus recording rule to compute the rolling baseline and a Grafana alerting rule to compare the current value. This is a configuration item, not a code change, but it must be implemented before the evaluation framework is operational in production.

## Implementation Status

**As of 2026-05-19:**

**Implemented:**

- 8 Grafana dashboards are provisioned covering database, Redis, queues, workers, LLM costs, and other infrastructure metrics.
- Prometheus scrapes 4 targets: RabbitMQ exporter, Postgres exporter, Redis exporter, and the NestJS API.
- All Python workers use `structlog` for structured JSON logging.
- Dashboard-as-code provisioning via Grafana JSON models in the repository.

**Not implemented:**

- **Python workers have no Prometheus metrics endpoint.** The ADR specifies that all components emit metrics through the OTEL pipeline. Python workers (campaign detection, cognitive enrichment, CLIP embeddings, graph features, temporal features, shield, radar) do not expose metrics to Prometheus. They are invisible to the monitoring stack from a metrics perspective — only their RabbitMQ queue depths are observable.
- **No alerting rules are configured.** The ADR specifies specific alerting thresholds for both page-on-call (PagerDuty) and create-ticket severity levels. No alerting rules exist in the Prometheus or Grafana configuration. All the thresholds documented in this ADR (queue depth > 10K, DLQ > 0, error rate > 5%, etc.) are not enforced.
- **No error tracking service is deployed.** The ADR assumes structured logging with trace correlation provides sufficient error visibility. In practice, errors in Python workers are logged to stdout but not aggregated, searched, or alerted on. No Sentry, Bugsnag, or equivalent error tracking service is configured.
- **OTEL trace context propagation across RabbitMQ is not verified.** The ADR specifies W3C TraceContext propagation in AMQP message headers linking TypeScript producers to Python consumers. While the OTEL SDK is configured in TypeScript services, the end-to-end trace correlation across the language boundary has not been validated.
- **Most services lack health check endpoints.** The ADR assumes readiness probes absorb OTEL initialization overhead. Many services do not expose health check endpoints for Kubernetes probes.
