# ADR-039: Kubernetes Namespace Design

**Date**: 2026-05-19
**Status**: Accepted
**Deciders**: Dissipate Core Team
**Category**: Technical

## Context

Dissipate's production deployment spans multiple service types with different resource requirements, security boundaries, and scaling characteristics: stateless API servers, GPU-accelerated ML workers, stateful databases, message brokers, and monitoring infrastructure. Kubernetes namespaces provide the primary mechanism for organizing these workloads into logical groups with independent resource quotas, network policies, and RBAC controls.

A single-namespace deployment simplifies configuration but provides no isolation between workloads. A runaway ML worker consuming all available GPU memory would impact the API server's ability to serve requests. A compromised worker pod could access database credentials stored in secrets in the same namespace.

## Decision

Deploy Dissipate across six Kubernetes namespaces, each containing workloads with shared resource profiles and security requirements.

### Namespace Topology

| Namespace                 | Workloads                                                                                                                    | Rationale                                                                   |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `dissipate-api`           | API gateway, WebSocket gateway, outbox publisher                                                                             | User-facing services with HPA scaling on CPU/request rate                   |
| `dissipate-data`          | TimescaleDB (StatefulSet), Redis                                                                                             | Stateful data stores requiring persistent volumes and strict access control |
| `dissipate-ingestion`     | Validation worker, dedup worker, trust scoring worker                                                                        | Pipeline stage 1: high-throughput, CPU-bound observation processing         |
| `dissipate-ml`            | CLIP worker, steganalysis worker, ML ensemble worker, cognitive enrichment worker                                            | GPU-accelerated workers requiring `nvidia.com/gpu` resource requests        |
| `dissipate-observability` | Prometheus, Grafana, Loki, OTEL Collector, Jaeger                                                                            | Monitoring stack isolated from application workloads                        |
| `dissipate-workers`       | Campaign detection, graph features, temporal features, Shield worker, Radar worker, push notification worker, data collector | Non-GPU Python and TypeScript workers                                       |

### Network Policies

Each namespace has a default-deny ingress policy. Explicit `NetworkPolicy` resources allow only the required traffic flows:

- `dissipate-api` accepts ingress from the cluster ingress controller (external traffic) and from `dissipate-workers` (internal callbacks).
- `dissipate-data` accepts ingress only from `dissipate-api`, `dissipate-ingestion`, `dissipate-ml`, and `dissipate-workers`. No external traffic reaches data stores.
- `dissipate-ingestion` accepts ingress only from RabbitMQ (in `dissipate-data`) and publishes to RabbitMQ.
- `dissipate-ml` accepts ingress only from RabbitMQ and publishes results back to RabbitMQ.
- `dissipate-observability` accepts ingress from all namespaces (for metric/log shipping) and from the ingress controller (Grafana dashboard access).
- `dissipate-workers` accepts ingress only from RabbitMQ.

### StatefulSets for TimescaleDB

TimescaleDB runs as a StatefulSet in `dissipate-data` with persistent volume claims for data directories. StatefulSets provide stable network identities and ordered pod management required for database workloads. Pod anti-affinity rules ensure replicas (when configured) are scheduled on different nodes.

### HPA Scaling Targets

| Workload           | Metric                     | Target         | Min/Max pods |
| ------------------ | -------------------------- | -------------- | ------------ |
| API gateway        | CPU utilization            | 70%            | 2 / 10       |
| WebSocket gateway  | Active connections per pod | 8,000          | 2 / 8        |
| Ingestion workers  | RabbitMQ queue depth       | 1,000 messages | 1 / 5        |
| ML workers         | GPU utilization            | 80%            | 1 / 4        |
| Campaign detection | RabbitMQ queue depth       | 500 messages   | 1 / 3        |

Custom metrics (queue depth, WebSocket connections) are exposed to the HPA via the Prometheus adapter, which translates Prometheus metrics into Kubernetes custom metrics API responses.

## Consequences

### Positive

- Namespace isolation prevents resource exhaustion in one workload type from cascading to others. A GPU memory leak in the CLIP worker does not affect API gateway availability.
- Network policies enforce least-privilege network access. A compromised worker pod in `dissipate-workers` cannot directly access TimescaleDB — it can only communicate via RabbitMQ.
- Per-namespace resource quotas allow setting memory and CPU limits appropriate to each workload type. GPU resource requests are confined to `dissipate-ml`.
- HPA scaling targets can be tuned independently per namespace based on the workload's scaling characteristics.

### Negative

- Six namespaces increase deployment configuration complexity. Each namespace requires its own secrets, service accounts, network policies, and resource quotas. Cross-namespace service discovery uses fully-qualified DNS names (`service.namespace.svc.cluster.local`).
- RabbitMQ being in `dissipate-data` means all worker namespaces require network access to the data namespace. This is a wide access pattern that partially undermines the isolation benefit.
- Custom metrics HPA requires deploying and maintaining the Prometheus adapter, adding an operational dependency between the observability and application namespaces.

### Neutral

- The namespace design is a deployment concern, not an application concern. Application code is unaware of namespaces. Service URLs are configured via environment variables, not hardcoded namespace references.
- Adding new worker types requires creating a deployment in the appropriate namespace and adding a network policy rule. No namespace restructuring is needed for incremental service additions.
