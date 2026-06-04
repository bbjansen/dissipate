# Dissipate — Infrastructure & Deployment Spec

**Date**: 2026-05-17
**Version**: 1.0
**Status**: Draft — Pending Review
**Component**: Infrastructure & Deployment Layer

---

## Table of Contents

1. [Purpose & Responsibilities](#1-purpose--responsibilities)
2. [Kubernetes Namespace Topology](#2-kubernetes-namespace-topology)
3. [Pod Topology & Resource Requests](#3-pod-topology--resource-requests)
4. [HPA Scaling Triggers](#4-hpa-scaling-triggers)
5. [GPU Worker Nodes](#5-gpu-worker-nodes)
6. [Helm Chart Structure](#6-helm-chart-structure)
7. [Terraform Modules](#7-terraform-modules)
8. [CI/CD Pipeline (GitHub Actions)](#8-cicd-pipeline-github-actions)
9. [Secrets Management](#9-secrets-management)
10. [Zero-Trust Network Security](#10-zero-trust-network-security)
11. [Backup & Disaster Recovery](#11-backup--disaster-recovery)
12. [Multi-Region Considerations (Future)](#12-multi-region-considerations-future)
13. [Testing the Infrastructure](#13-testing-the-infrastructure)
14. [Dependencies](#14-dependencies)

---

## 1. Purpose & Responsibilities

This spec defines the complete infrastructure-as-code for all Dissipate services. It is the single authoritative reference for how every component is deployed, scaled, secured, and observed. No service goes to production without a corresponding definition in this spec.

### Scope

- Kubernetes namespace layout and network policies
- Pod resource definitions, replica schedules, and disruption budgets
- Horizontal pod autoscaling rules including queue-depth-based scaling via KEDA
- GPU node pool configuration for ML workers
- Helm chart structure and environment-specific values inheritance
- Terraform module structure for cloud provisioning
- GitHub Actions CI/CD pipeline for all component types
- Secrets management via External Secrets Operator and cloud KMS
- Zero-trust mTLS between pods using SPIFFE/SPIRE
- Backup schedules and recovery time/point objectives for each data store
- Multi-region readiness design (deferred, not ignored)
- Infrastructure testing and chaos engineering

### Design Principles

**Security-first**: All inter-pod traffic is encrypted via mTLS. External traffic terminates TLS at the CDN edge (Cloudflare). The database layer and message queue are never exposed to the public internet.

**Availability-first**: Multi-availability-zone pod spread, PodDisruptionBudgets, and quorum-based RabbitMQ ensure no single node failure takes down the platform. Cloudflare absorbs DDoS before traffic reaches the Kubernetes API layer (per research 017).

**Incremental scaling**: Infrastructure is designed in three stages — MVP, Growth, and Scale — matching the scaling strategy in ADRs 002 and 004 and the scalability roadmap in section 13 of the design document. Over-provisioning at MVP stage is deliberately avoided.

**Privacy by infrastructure**: HMAC keys and database credentials are never in environment variables. They are injected from Kubernetes Secrets mounted as files. The dp_epsilon CI invariant test (design doc section 9.5) runs in every pipeline; a failed invariant blocks the deploy.

---

## 2. Kubernetes Namespace Topology

### 2.1 Namespace Definitions

Six namespaces provide isolation boundaries between functional domains. Each namespace has a default-deny network policy applied at creation; all allowed traffic is explicitly permitted by supplementary NetworkPolicy resources.

| Namespace                 | Purpose                                                | Contains                                                                                                                          |
| ------------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| `dissipate-ingestion`     | Public-facing ingestion boundary                       | Ingestion Service (NestJS), validation workers, deduplication workers, trust scoring workers                                      |
| `dissipate-workers`       | Internal NestJS and lightweight Python feature workers | TypeScript feature extraction (graph edge, URL resolution, temporal, cognitive, LLM enrichment), campaign consolidation worker    |
| `dissipate-api`           | Analyst-facing API and real-time gateway               | Analyst REST API (NestJS), WebSocket Gateway (NestJS), dashboard frontend serving                                                 |
| `dissipate-data`          | Stateful data layer                                    | TimescaleDB (PostgreSQL + extensions), Redis, RabbitMQ cluster operator, pgBouncer connection pooler                              |
| `dissipate-ml`            | GPU-accelerated ML inference                           | CLIP worker, Steganalysis worker (SRNet/EfficientNet), ML Ensemble scoring worker, Ollama self-hosted LLM, account scoring worker |
| `dissipate-observability` | Observability stack                                    | OpenTelemetry Collector, Prometheus, Grafana, Loki, Alertmanager                                                                  |

### 2.2 Network Policies

The governing rule is: **default deny-all; explicit allow**. A `NetworkPolicy` with `podSelector: {}` and no ingress/egress rules is applied to every namespace at creation time. All permitted flows are listed below.

#### Permitted Ingress Flows

```
External (Cloudflare → Ingress Controller):
  dissipate-ingestion:  port 8080  (ingestion API)
  dissipate-api:        port 8080  (analyst REST API)
  dissipate-api:        port 8081  (WebSocket Gateway)

dissipate-ingestion → dissipate-data:
  TimescaleDB:  port 5432  (observation writes, event log writes)
  RabbitMQ:     port 5672  (publish to ingest.raw exchange)
  redis-ephemeral: port 6379  (rate limiting, collector trust cache)

dissipate-workers → dissipate-data:
  TimescaleDB:  port 5432  (observation reads/writes, edge writes)
  RabbitMQ:     port 5672  (consume from analysis.* queues, publish to alerts.trigger)
  redis-ephemeral: port 6379  (score cache, dedup set)

dissipate-ml → dissipate-data:
  TimescaleDB:  port 5432  (media_fingerprints writes, account score writes)
  RabbitMQ:     port 5672  (consume from q.feature.clip, q.feature.stego, q.feature.ml_score)
  redis-ephemeral: port 6379  (score cache read/write)

dissipate-api → dissipate-data:
  TimescaleDB:  port 5432  (analyst read queries via pgBouncer)
  RabbitMQ:     port 5672  (consume from q.alert.push for WebSocket fan-out)
  redis-auth:      port 6379  (session tokens — AOF persistence required)
  redis-ephemeral: port 6379  (socket.io adapter — expendable state)

dissipate-observability → all namespaces:
  port 8080/9090 scrape (Prometheus metrics endpoints)
  port 4317      (OTLP gRPC trace push from all namespaces)

dissipate-observability → dissipate-data:
  port 9090      (Prometheus metrics scrape — postgres-exporter, rabbitmq-exporter)
```

#### Explicitly Blocked

- `dissipate-ingestion` cannot reach `dissipate-api` (ingestion is write-only into the data layer)
- `dissipate-ml` cannot reach `dissipate-api` or `dissipate-ingestion`
- No namespace can reach `dissipate-data` on any port other than those listed
- `dissipate-data` initiates no outbound connections (stateful components are passive)
- The public internet cannot reach `dissipate-data`, `dissipate-workers`, or `dissipate-ml` directly

---

## 3. Pod Topology & Resource Requests

### 3.1 Scaling Stages Definition

- **MVP**: < 1K users, < 100K events/day
- **Growth**: 1K–500K users, 100K–50M events/day
- **Scale**: 500K+ users, 50M+ events/day

### 3.2 Pod Resource Table

| Service                                              | Type                       | Replicas (Format: MVP / Growth / Scale) | CPU Request | CPU Limit | Memory Request | Memory Limit | GPU     | PDB Min-Available |
| ---------------------------------------------------- | -------------------------- | --------------------------------------- | ----------- | --------- | -------------- | ------------ | ------- | ----------------- |
| **Ingestion Service**                                | Deployment                 | 2 / 6 / 20                              | 250m        | 1000m     | 256Mi          | 512Mi        | None    | 1                 |
| **Validation Worker**                                | Deployment                 | 2 / 6 / 20                              | 250m        | 500m      | 256Mi          | 512Mi        | None    | 1                 |
| **Deduplication Worker**                             | Deployment                 | 2 / 4 / 10                              | 250m        | 500m      | 256Mi          | 512Mi        | None    | 1                 |
| **Trust Scoring Worker**                             | Deployment                 | 2 / 4 / 10                              | 250m        | 500m      | 256Mi          | 512Mi        | None    | 1                 |
| **TS Feature Worker** (graph/URL/temporal/cognitive) | Deployment                 | 2 / 8 / 30                              | 500m        | 2000m     | 512Mi          | 1Gi          | None    | 1                 |
| **LLM Enrichment Worker** (NestJS, Ollama client)    | Deployment                 | 1 / 3 / 8                               | 500m        | 1000m     | 512Mi          | 1Gi          | None    | 1                 |
| **Campaign Consolidation Worker**                    | Deployment                 | 1 / 2 / 6                               | 1000m       | 4000m     | 2Gi            | 8Gi          | None    | 1                 |
| **Analyst REST API**                                 | Deployment                 | 2 / 6 / 20                              | 500m        | 1000m     | 512Mi          | 1Gi          | None    | 1                 |
| **WebSocket Gateway**                                | Deployment                 | 2 / 4 / 10                              | 500m        | 1000m     | 512Mi          | 1Gi          | None    | 1                 |
| **CLIP Worker** (Python, GPU)                        | Deployment                 | 1 / 2 / 5                               | 500m        | 2000m     | 2Gi            | 8Gi          | 1× A10  | 1                 |
| **Steganalysis Worker** (Python, GPU)                | Deployment                 | 1 / 2 / 5                               | 500m        | 2000m     | 2Gi            | 8Gi          | 1× A10  | 1                 |
| **ML Ensemble Scoring Worker** (Python)              | Deployment                 | 1 / 3 / 8                               | 500m        | 2000m     | 1Gi            | 4Gi          | 0 (CPU) | 1                 |
| **Ollama LLM Server** (self-hosted, production)      | Deployment                 | 0 / 1 / 2                               | 2000m       | 8000m     | 8Gi            | 32Gi         | 1× A10  | 1                 |
| **Account Scoring Worker** (Python)                  | Deployment                 | 1 / 3 / 8                               | 500m        | 2000m     | 1Gi            | 4Gi          | None    | 1                 |
| **TimescaleDB**                                      | StatefulSet                | 1 / 1 / 1 (Citus at Scale)              | 4000m       | 8000m     | 16Gi           | 32Gi         | None    | 1                 |
| **pgBouncer**                                        | Deployment                 | 1 / 2 / 4                               | 100m        | 500m      | 128Mi          | 256Mi        | None    | 1                 |
| **Redis**                                            | StatefulSet                | 1 / 3 / 6                               | 500m        | 1000m     | 1Gi            | 4Gi          | None    | 1                 |
| **RabbitMQ**                                         | StatefulSet (via Operator) | 1 / 3 / 6                               | 500m        | 2000m     | 1Gi            | 4Gi          | None    | 2                 |
| **OTEL Collector**                                   | DaemonSet                  | 1/node                                  | 100m        | 250m      | 128Mi          | 256Mi        | None    | N/A               |
| **Prometheus**                                       | StatefulSet                | 1 / 1 / 2                               | 500m        | 2000m     | 2Gi            | 8Gi          | None    | 1                 |
| **Grafana**                                          | Deployment                 | 1 / 2 / 2                               | 250m        | 500m      | 256Mi          | 512Mi        | None    | 1                 |
| **Loki**                                             | StatefulSet                | 1 / 2 / 3                               | 500m        | 2000m     | 1Gi            | 4Gi          | None    | 1                 |

### 3.3 Liveness and Readiness Probes

All NestJS services expose:

- `GET /health/live` — liveness: returns 200 if the process is running. Fails only if the event loop is blocked or the process has deadlocked. Initial delay: 10s; period: 15s; failure threshold: 3.
- `GET /health/ready` — readiness: returns 200 only if the service has an active database connection and a confirmed RabbitMQ channel. Removes the pod from load balancer rotation during reconnection. Initial delay: 15s; period: 10s; failure threshold: 3.

All Python workers expose:

- `GET /health/live` (port 8090) — basic process check via FastAPI health endpoint. Initial delay: 15s; period: 20s; failure threshold: 3.
- `GET /health/ready` (port 8090) — confirms RabbitMQ connection and model weights are loaded. GPU workers also confirm CUDA device availability. Initial delay: 30s (GPU model load takes 15-25s); period: 10s; failure threshold: 5.

StatefulSets (TimescaleDB, Redis, RabbitMQ) use operator-managed health checks. The RabbitMQ Cluster Operator manages quorum membership liveness; TimescaleDB uses a `pg_isready` exec probe.

### 3.4 Topology Spread Constraints

For all Deployments with `replicas >= 2`, a `topologySpreadConstraint` is applied to spread pods across availability zones:

```yaml
topologySpreadConstraints:
  - maxSkew: 1
    topologyKey: topology.kubernetes.io/zone
    whenUnsatisfiable: DoNotSchedule
    labelSelector:
      matchLabels:
        app: <service-name>
```

This ensures that a single AZ failure does not take down all replicas of a service. Required for Kubernetes clusters deployed across at least 3 AZs.

---

## 4. HPA Scaling Triggers

### 4.1 Why KEDA for Queue-Depth Scaling

Standard Kubernetes HPA scales on CPU and memory metrics exposed via the Metrics API. RabbitMQ queue depth is not a CPU signal — a queue can be 100K messages deep while workers are waiting on I/O, showing near-zero CPU. Scaling on CPU alone would cause queue depth to grow unboundedly during I/O-bound bursts.

KEDA (Kubernetes Event-Driven Autoscaler) adds a `ScaledObject` CRD that polls external metrics sources — including RabbitMQ via the AMQP Management API — and translates queue depth directly into a replica target. KEDA scales to zero when queues are empty, which matters at MVP stage when there is no continuous traffic.

KEDA is installed as a cluster-level operator. It creates HPA objects backed by external metric sources; the Kubernetes HPA controller then manages the actual scaling loop.

### 4.2 Scaling Rules by Component

#### Ingestion Service — Requests Per Second (RPS)

```yaml
apiVersion: keda.sh/v1alpha1
kind: ScaledObject
metadata:
  name: ingestion-service-scaler
  namespace: dissipate-ingestion
spec:
  scaleTargetRef:
    name: ingestion-service
  minReplicaCount: 2
  maxReplicaCount: 20
  triggers:
    - type: prometheus
      metadata:
        serverAddress: http://prometheus.dissipate-observability:9090
        metricName: ingestion_rps
        query: |
          sum(rate(http_requests_total{
            job="ingestion-service",
            handler="/v1/ingest/observations"
          }[1m]))
        threshold: '100' # scale up when > 100 RPS per replica
```

At 100 RPS per replica target, 20 replicas handle 2,000 RPS steady-state. Peak DDoS mitigation occurs at the Cloudflare layer before requests reach this component (per research 017).

#### Analysis Workers — RabbitMQ Queue Depth (KEDA)

Each worker type has an independent ScaledObject targeting its queue. Representative example for the TypeScript feature extraction worker pool:

```yaml
apiVersion: keda.sh/v1alpha1
kind: ScaledObject
metadata:
  name: ts-feature-worker-scaler
  namespace: dissipate-workers
spec:
  scaleTargetRef:
    name: ts-feature-worker
  minReplicaCount: 2
  maxReplicaCount: 30
  cooldownPeriod: 60 # seconds before scaling down
  pollingInterval: 15 # seconds between queue depth polls
  triggers:
    - type: rabbitmq
      metadata:
        host: amqp://rabbitmq.dissipate-data:5672
        queueName: q.feature.graph
        mode: QueueLength
        value: '5000' # target messages per replica
```

```yaml
# Deduplication worker
minReplicaCount: 2
maxReplicaCount: 10
queueName: q.dedup
value: "1000"

# Validation worker
minReplicaCount: 2
maxReplicaCount: 20
queueName: q.validate
value: "1000"

# Trust scoring worker
minReplicaCount: 2
maxReplicaCount: 10
queueName: q.trust_score
value: "1000"

# Cognitive worker (LLM enrichment merged in; formerly q.feature.llm)
minReplicaCount: 1
maxReplicaCount: 8
queueName: q.feature.cognitive
value: "500"     # LLM calls are slow; scale more aggressively per message

# Campaign consolidation worker
minReplicaCount: 1
maxReplicaCount: 6
queueName: q.consolidate
value: "200"     # memory-intensive; conservative upper bound
```

#### Python ML Workers — RabbitMQ Queue Depth (KEDA)

```yaml
# Account scoring worker (CPU)
minReplicaCount: 1
maxReplicaCount: 8
queueName: q.feature.ml_score
value: "2000"

# CLIP worker (GPU)
minReplicaCount: 1
maxReplicaCount: 5
queueName: q.feature.clip
value: "500"
nodeSelector:
  cloud.google.com/gke-accelerator: nvidia-a10  # or equivalent

# Steganalysis worker (GPU)
minReplicaCount: 1
maxReplicaCount: 5
queueName: q.feature.stego
value: "500"
nodeSelector:
  cloud.google.com/gke-accelerator: nvidia-a10
```

#### WebSocket Gateway — Connected Client Count

```yaml
apiVersion: keda.sh/v1alpha1
kind: ScaledObject
metadata:
  name: websocket-gateway-scaler
  namespace: dissipate-api
spec:
  scaleTargetRef:
    name: websocket-gateway
  minReplicaCount: 2
  maxReplicaCount: 10
  triggers:
    - type: prometheus
      metadata:
        serverAddress: http://prometheus.dissipate-observability:9090
        metricName: websocket_active_connections
        query: |
          sum(socketio_connected_clients{job="websocket-gateway"})
            / count(up{job="websocket-gateway"})
        threshold: '8000' # target 8K connections per pod; max is 10K
```

Socket.IO connections are stateful. When scaling down, KEDA respects the `cooldownPeriod` (120 seconds for the WebSocket gateway) to allow existing sessions to drain via the Redis adapter before the pod is terminated.

#### ML Workers — GPU Utilization (DCGM)

GPU utilization metrics are emitted by the NVIDIA DCGM Exporter (deployed as a DaemonSet on GPU nodes) and scraped by Prometheus:

```yaml
triggers:
  - type: prometheus
    metadata:
      serverAddress: http://prometheus.dissipate-observability:9090
      metricName: gpu_utilization
      query: |
        avg(DCGM_FI_DEV_GPU_UTIL{
          kubernetes_pod_namespace="dissipate-ml"
        })
      threshold: '70' # scale up when average GPU utilization > 70%
```

GPU scaling has a slower cooldown (180s) because model weight loading on a new GPU pod takes 15–25 seconds and premature scale-down wastes the cold-start cost.

### 4.3 Scale-to-Zero

MVP stage: all worker Deployments are allowed to scale to zero when queues are empty. This is controlled by setting `minReplicaCount: 0` in the KEDA ScaledObject at the MVP environment values level. At Growth stage, `minReplicaCount` is raised to the values in the table above to maintain warm capacity.

Exception: the Ingestion Service and WebSocket Gateway never scale to zero (minimum 2 replicas) because they serve synchronous user requests.

---

## 5. GPU Worker Nodes

### 5.1 Node Pool Configuration

GPU nodes are a separate node pool, isolated from CPU workloads via Kubernetes node taints. This prevents CPU-only pods from being accidentally scheduled on expensive GPU instances.

```yaml
# Node taint applied to all GPU nodes
taints:
  - key: nvidia.com/gpu
    value: 'true'
    effect: NoSchedule

# Node label for targeted scheduling
labels:
  accelerator: nvidia-a10
  node-type: gpu-worker
```

All GPU pods must include a matching toleration and node selector:

```yaml
tolerations:
  - key: nvidia.com/gpu
    operator: Equal
    value: 'true'
    effect: NoSchedule
nodeSelector:
  node-type: gpu-worker
```

### 5.2 GPU Instance Specification

| Parameter          | Value                                                                                      |
| ------------------ | ------------------------------------------------------------------------------------------ |
| Instance type      | NVIDIA A10 (24GB VRAM) — AWS: `g5.xlarge` or `g5.2xlarge`; GCP: `a2-highgpu-1g` equivalent |
| vCPUs per node     | 4–8                                                                                        |
| RAM per node       | 16–32 GB                                                                                   |
| GPUs per node      | 1                                                                                          |
| OS                 | Ubuntu 22.04 LTS with NVIDIA GPU Operator                                                  |
| Kubernetes version | Matches cluster control plane                                                              |

At Scale stage, evaluate NVIDIA A100 (40GB or 80GB) for the Ollama LLM server if Mistral-7B or Llama-3.2 inference becomes the throughput bottleneck.

### 5.3 NVIDIA Device Plugin

The NVIDIA Device Plugin is deployed via the [GPU Operator](https://docs.nvidia.com/datacenter/cloud-native/gpu-operator/latest/index.html), which manages driver installation, the device plugin DaemonSet, and DCGM metrics export.

```yaml
# Helm install via GPU Operator
helm install gpu-operator nvidia/gpu-operator \
--namespace gpu-operator \
--set driver.enabled=true \
--set toolkit.enabled=true \
--set devicePlugin.enabled=true \
--set dcgmExporter.enabled=true \
--set dcgmExporter.serviceMonitor.enabled=true
```

GPU resource is requested as `nvidia.com/gpu: 1` in container resources. Fractional GPU is not used; each GPU pod gets exclusive access to one GPU to avoid VRAM contention between CLIP and Steganalysis models.

### 5.4 GPU Workers That Require GPU

| Worker                  | Model                                | GPU Required | Reason                                                                                                                                      |
| ----------------------- | ------------------------------------ | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| **CLIP Worker**         | ViT-B/32 via OpenCLIP                | Yes          | CLIP ViT-B/32 inference is 30–60× faster on GPU than CPU at the batch sizes needed for real-time media fingerprinting                       |
| **Steganalysis Worker** | SRNet / EfficientNet-B0              | Yes          | SRNet image analysis is computationally equivalent to CLIP inference; CPU inference latency exceeds acceptable queue processing time        |
| **Ollama LLM Server**   | Mistral-7B or Llama-3.2 (production) | Yes          | 7B parameter model inference is viable on CPU but at 2–5 tokens/sec; GPU raises this to 30–80 tokens/sec, making batch enrichment practical |
| **ML Ensemble Scoring** | MLP / XGBoost (<100MB)               | No           | Feature vectors are small; CPU inference is sufficient                                                                                      |
| **Account Scoring**     | Fine-tuned MLP                       | No           | Same as above                                                                                                                               |

### 5.5 GPU ResourceQuota

A `ResourceQuota` in `dissipate-ml` prevents any single worker type from monopolizing the GPU pool:

```yaml
apiVersion: v1
kind: ResourceQuota
metadata:
  name: gpu-quota
  namespace: dissipate-ml
spec:
  hard:
    requests.nvidia.com/gpu: '14' # total GPU requests in namespace (CLIP max 5 + Stego max 5 + Ollama max 2 = 12; +2 buffer for rolling updates)
    limits.nvidia.com/gpu: '14'
    # Per-workload limits enforced by LimitRange:
    #   CLIP workers:        max 5 GPU
    #   Stego workers:       max 5 GPU
    #   Ollama LLM server:   max 2 GPU
```

A `LimitRange` object in the namespace caps GPU requests per pod to 1, ensuring no single pod claims multiple GPUs without explicit override review.

---

## 6. Helm Chart Structure

### 6.1 Repository Layout

```
charts/
├── dissipate/                        # Umbrella chart
│   ├── Chart.yaml
│   ├── values.yaml                   # Base defaults (all environments)
│   ├── values-dev.yaml               # Dev overrides
│   ├── values-staging.yaml           # Staging overrides
│   ├── values-production.yaml        # Production overrides
│   └── charts/                       # Subcharts (dependencies)
│       ├── ingestion-service/
│       │   ├── Chart.yaml
│       │   ├── values.yaml
│       │   └── templates/
│       │       ├── deployment.yaml
│       │       ├── hpa.yaml
│       │       ├── service.yaml
│       │       ├── serviceaccount.yaml
│       │       ├── pdb.yaml
│       │       ├── networkpolicy.yaml
│       │       └── configmap.yaml
│       ├── ts-feature-worker/
│       ├── ml-workers/               # Subchart for all Python ML workers
│       ├── websocket-gateway/
│       ├── analyst-api/
│       ├── campaign-consolidation/
│       ├── timescaledb/              # Wraps CloudNativePG or Zalando operator
│       ├── redis/                    # Wraps Bitnami Redis chart
│       ├── rabbitmq/                 # Wraps Bitnami RabbitMQ chart
│       ├── keda-scaledobjects/       # All ScaledObject resources
│       ├── spire/                    # SPIFFE/SPIRE agent + server
│       └── observability/            # OTEL collector, Prometheus, Grafana, Loki
```

### 6.2 Parameterized Values

The following values are environment-specific and must be set per environment in `values-{env}.yaml`. They are never hardcoded in chart templates.

| Parameter                                 | What it controls                     | Example (production)      |
| ----------------------------------------- | ------------------------------------ | ------------------------- |
| `global.imageTag`                         | Container image tag for all services | `2026.05.17-a3f2c1`       |
| `global.imageRegistry`                    | Container registry URL               | `registry.dissipate.io`   |
| `ingestionService.replicaCount`           | Initial replica count                | `6`                       |
| `ingestionService.resources.requests.cpu` | CPU request                          | `250m`                    |
| `ingestionService.hpa.maxReplicas`        | HPA upper bound                      | `20`                      |
| `tsFeatureWorker.replicaCount`            | Initial replica count                | `8`                       |
| `mlWorkers.clip.replicaCount`             | CLIP worker replicas                 | `2`                       |
| `mlWorkers.clip.nodeSelector`             | GPU node selector                    | `{node-type: gpu-worker}` |
| `timescaledb.persistence.size`            | PVC size for TimescaleDB             | `2Ti`                     |
| `timescaledb.resources.requests.memory`   | DB memory request                    | `16Gi`                    |
| `redis.cluster.enabled`                   | Enable Redis cluster mode            | `true`                    |
| `rabbitmq.replicaCount`                   | RabbitMQ cluster nodes               | `3`                       |
| `rabbitmq.quorumQueues.enabled`           | Enable quorum queues                 | `true`                    |
| `keda.enabled`                            | Enable KEDA ScaledObjects            | `true`                    |
| `spire.enabled`                           | Enable SPIFFE/SPIRE                  | `true`                    |
| `observability.retention`                 | Prometheus retention period          | `30d`                     |

### 6.3 Values Inheritance Model

Values are layered in order from lowest to highest priority:

```
charts/dissipate/values.yaml          (base: safe defaults, MVP-scale)
    +
values-{env}.yaml                     (environment override: replicas, resources, feature flags)
    +
--set arguments at deploy time        (CI/CD: image tag, secrets injection path)
```

This means `values.yaml` contains all keys with their MVP defaults. `values-production.yaml` only overrides keys that differ from MVP. A missing key in the environment file falls back to the base default, preventing silent misconfigurations.

### 6.4 Chart Versioning

Chart versions follow semantic versioning independent of the application version. The `global.imageTag` parameter pins the application version. Helm release history provides rollback capability: `helm rollback dissipate <revision>` redeploys the previous chart and image combination without a new CI run.

---

## 7. Terraform Modules

### 7.1 Module Structure

```
terraform/
├── modules/
│   ├── kubernetes-cluster/           # Kubernetes control plane + node pools
│   ├── gpu-node-pool/                # GPU-accelerated node pool
│   ├── timescaledb/                  # Managed PostgreSQL with TimescaleDB
│   ├── redis/                        # Managed Redis
│   ├── rabbitmq/                     # Self-managed on Kubernetes via RabbitMQ Cluster Operator; AmazonMQ not used — does not support RabbitMQ Streams
│   ├── container-registry/           # Private container image registry
│   ├── networking/                   # VPC, subnets, security groups
│   ├── dns-tls/                      # DNS records, ACM/Let's Encrypt TLS certificates
│   └── kms/                          # KMS key rings for secrets encryption
├── environments/
│   ├── dev/
│   │   ├── main.tf
│   │   ├── variables.tf
│   │   └── terraform.tfvars
│   ├── staging/
│   └── production/
└── shared/
    ├── backend.tf                    # Remote state (S3 + DynamoDB or GCS)
    └── providers.tf
```

### 7.2 Module Responsibilities

#### `kubernetes-cluster`

Provisions the Kubernetes control plane and standard CPU node pools.

- **AWS**: EKS cluster with managed node groups. Node instance type: `m6i.xlarge` (4 vCPU, 16GB) for standard workers; `m6i.2xlarge` (8 vCPU, 32GB) for Campaign Consolidation nodes.
- **GCP**: GKE Autopilot or Standard. Standard mode required at Growth+ for node-level GPU configuration.
- **Azure**: AKS with system and user node pools.
- Outputs: `kubeconfig`, `cluster_endpoint`, `cluster_ca_certificate`.

Parameters: `cluster_name`, `kubernetes_version`, `node_count_min`, `node_count_max`, `region`, `availability_zones`.

#### `gpu-node-pool`

Adds a GPU node pool to an existing cluster.

- **AWS**: `g5.xlarge` (1× A10G, 4 vCPU, 16GB RAM). Auto-scaling group: min 1, max 5 at Growth; min 2, max 10 at Scale.
- **GCP**: `n1-standard-4` with `nvidia-tesla-a10` accelerator.
- Applies node taint `nvidia.com/gpu=true:NoSchedule` automatically.
- Outputs: `node_pool_name`, `node_pool_instance_type`.

#### `timescaledb`

Provisions managed PostgreSQL with TimescaleDB extension.

- **AWS**: RDS PostgreSQL 16 with the TimescaleDB extension. At MVP: `db.m6g.xlarge` (4 vCPU, 16GB RAM, 500GB gp3 storage). At Growth: `db.m6g.2xlarge` with Multi-AZ standby. At Scale: evaluate Citus on `db.m6g.4xlarge` or self-managed on EKS with CloudNativePG operator.
- **GCP**: Cloud SQL for PostgreSQL 16 with TimescaleDB extension via custom database flags (Cloud SQL supports TimescaleDB as an extension via `cloudsql.enable_pglogical` and third-party extension support).
- Automated daily snapshots retained for 7 days (MVP) / 35 days (Growth+).
- WAL shipping enabled for PITR at Growth stage.
- Outputs: `db_endpoint`, `db_port`, `db_name`.

Note: TimescaleDB distributed hypertables are not used (ADR-002). The RDS instance is single-node through the Growth stage. Citus migration at Scale stage requires a separate `citus-cluster` module (out of scope for MVP Terraform).

#### `pgbouncer`

pgBouncer is deployed as a connection pooler that sits between all application services and PostgreSQL/TimescaleDB. It reduces connection overhead for short-lived analysis pipeline workers, which open and close database connections frequently.

```yaml
# pgBouncer connection pooler sits between all application services and PostgreSQL/TimescaleDB
# Reduces connection overhead for short-lived analysis pipeline workers

pgBouncer deployment:
  - Service name: pgbouncer (namespace: dissipate-data)
  - Port: 5432 (same as PostgreSQL, transparent to applications)
  - Pool mode: transaction (recommended for short-lived worker connections)
  - Max client connections: 1000
  - Default pool size: 20 per database/user pair

Connection strings (via pgBouncer, not direct to PostgreSQL):
  Ingestion Service: postgresql://dissipate_ingest@pgbouncer:5432/dissipate
  Analysis Pipeline Workers: postgresql://dissipate_worker@pgbouncer:5432/dissipate
  Campaign Detection: postgresql://dissipate_worker@pgbouncer:5432/dissipate

Direct PostgreSQL (bypassing pgBouncer, for migrations and DDL only):
  PGHOST_DIRECT: postgresql-timescaledb.dissipate-data.svc.cluster.local
```

- Deployed as a Kubernetes Deployment (not StatefulSet) — pgBouncer is stateless; connection state is held in memory and is ephemeral.
- Outputs: `pgbouncer_service_fqdn`, `pgbouncer_port`.

#### `redis`

Provisions managed Redis.

- **AWS**: ElastiCache for Redis. MVP: single-node `cache.m6g.large` (2 vCPU, 6.38GB). Growth: Redis Sentinel with 1 primary + 2 replicas. Scale: Redis Cluster with 3 shards.
- Encryption in transit (TLS) and at rest enabled.
- Automatic failover enabled at Growth stage.
- Outputs: `redis_endpoint`, `redis_port`.

#### `rabbitmq`

RabbitMQ is self-managed on Kubernetes using the RabbitMQ Cluster Operator (not AmazonMQ), because AmazonMQ does not support RabbitMQ Streams (required at Scale stage) or the full plugin ecosystem (consistent hashing exchange, federation).

This module:

- Installs the RabbitMQ Cluster Operator into the cluster
- Creates a `RabbitmqCluster` custom resource targeting `dissipate-data` namespace
- MVP: 1 replica; Growth: 3 replicas with quorum queues; Scale: 6 replicas with Streams
- Persistent storage: 50Gi SSD per node at Growth
- Outputs: `rabbitmq_service_fqdn`, `rabbitmq_management_port`.

#### `container-registry`

- **AWS**: Amazon ECR with image scanning enabled, lifecycle policies to retain the last 10 tagged images per repository.
- **GCP**: Google Artifact Registry.
- Outputs: `registry_url`, `repository_prefix`.

#### `networking`

VPC, subnets, security groups, and NAT gateway.

- Three availability zones.
- Public subnets: load balancers only.
- Private subnets: Kubernetes nodes, database, Redis.
- No database instance is placed in a public subnet.
- Security groups restrict database access to Kubernetes node CIDR only.
- Outputs: `vpc_id`, `private_subnet_ids`, `public_subnet_ids`.

#### `dns-tls`

- DNS: Route53 (AWS) or Cloud DNS (GCP) A/CNAME records for `api.dissipate.io`, `ws.dissipate.io`, `ingest.dissipate.io`.
- TLS: AWS Certificate Manager (ACM) for AWS deployments; cert-manager with Let's Encrypt for self-hosted and GCP deployments.
- Cloudflare DNS proxy is set upstream of the cloud DNS records for DDoS protection.
- Outputs: `api_fqdn`, `certificate_arn`.

#### `kms`

- **AWS**: AWS KMS Customer Managed Key (CMK) for: database encryption, Redis encryption, Kubernetes secrets envelope encryption, External Secrets Operator.
- **GCP**: Cloud KMS key rings.
- Key rotation enabled: annual automatic rotation.
- Outputs: `kms_key_arn`, `kms_key_id`.

---

## 8. CI/CD Pipeline (GitHub Actions)

### 8.1 Branch Strategy

```
feature/<type>/<ticket>-<description>   (developer working branch)
    |  pull request + review
    v
develop                                  (auto-deploy to dev environment)
    |  pull request + review + all checks pass
    v
main                                     (deploy to staging; smoke tests)
    |  manual gate: release tag created
    v
release/vX.Y.Z                           (deploy to production; blue/green)
```

No direct commits to `develop`, `main`, or `release/*`. All merges via pull request. Branch protection rules enforce at least one review approval and all required CI checks passing before merge.

### 8.2 TypeScript (NestJS) Pipeline

Applies to: Ingestion Service, Analysis Workers, Analyst API, WebSocket Gateway, Campaign Consolidation Worker, LLM Enrichment Worker.

```yaml
name: typescript-ci

on:
  push:
    branches: ['feature/**', 'develop', 'main']
  pull_request:
    branches: ['develop', 'main']

jobs:
  lint-typecheck:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '22'
          cache: 'npm'
      - run: npm ci
      - run: npm run lint # ESLint + Prettier check
      - run: npm run typecheck # tsc --noEmit

  test:
    needs: lint-typecheck
    runs-on: ubuntu-latest
    services:
      postgres:
        image: timescale/timescaledb-ha:pg16-latest
        env:
          POSTGRES_PASSWORD: test
        options: --health-cmd pg_isready
      redis:
        image: redis:7-alpine
      rabbitmq:
        image: rabbitmq:4-management-alpine
        options: --health-cmd "rabbitmq-diagnostics ping"
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '22'
          cache: 'npm'
      - run: npm ci
      - run: npm run test:unit
      - run: npm run test:integration # requires Postgres + RabbitMQ services above
      - run: npm run test:privacy # privacy invariant tests — BLOCKS MERGE on failure
        # Invariants tested:
        #   - No API endpoint returns raw text
        #   - No API endpoint returns un-noised embeddings
        #   - No API endpoint returns HMAC keys
        #   - dp_epsilon NOT NULL on all stored embeddings (DB assertion)
        #   - All response identifiers are pseudonymized

  build-push:
    needs: test
    if: github.ref == 'refs/heads/develop' || github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Build Docker image
        run: |
          docker build \
            --build-arg GIT_SHA=${{ github.sha }} \
            -t ${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}:${{ github.sha }} \
            .
      - name: Scan image for vulnerabilities
        uses: aquasecurity/trivy-action@master
        with:
          image-ref: ${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}:${{ github.sha }}
          exit-code: '1'
          severity: 'CRITICAL,HIGH'
      - name: Push to registry
        run: docker push ${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}:${{ github.sha }}

  deploy-staging:
    needs: build-push
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    environment: staging
    steps:
      - name: Deploy to staging via Helm
        run: |
          helm upgrade --install dissipate charts/dissipate \
            --namespace dissipate-prod \
            -f charts/dissipate/values-staging.yaml \
            --set global.imageTag=${{ github.sha }} \
            --atomic \
            --timeout 10m
      - name: Smoke test — staging
        run: npm run test:smoke -- --env staging
        # Smoke tests:
        #   - GET /health/ready returns 200 on all services
        #   - POST /v1/ingest/observations with valid payload returns 202
        #   - RabbitMQ management API confirms all queues exist
        #   - TimescaleDB: INSERT + SELECT returns correct result
        #   - Redis: SET + GET roundtrip < 5ms

  deploy-production:
    needs: deploy-staging
    if: startsWith(github.ref, 'refs/tags/release/')
    runs-on: ubuntu-latest
    environment: production # requires manual approval in GitHub Environments
    steps:
      - name: Blue/green deploy to production
        run: |
          helm upgrade --install dissipate-green charts/dissipate \
            --namespace dissipate-prod \
            -f charts/dissipate/values-production.yaml \
            --set global.imageTag=${{ github.sha }} \
            --atomic \
            --timeout 15m
      - name: Switch traffic to green (Ingress update)
        run: kubectl patch ingress dissipate-ingress -p '{"spec":{"rules":[{"host":"api.dissipate.io","http":{"paths":[{"backend":{"service":{"name":"dissipate-green-api"}}}]}}]}}'
      - name: Post-deploy smoke test — production
        run: npm run test:smoke -- --env production
```

### 8.3 Python Workers Pipeline

Applies to: CLIP Worker, Steganalysis Worker, ML Ensemble Scoring Worker, Account Scoring Worker, Ollama LLM Server wrapper.

```yaml
name: python-ci

jobs:
  lint:
    steps:
      - run: pip install ruff
      - run: ruff check . # replaces flake8 + isort
      - run: ruff format --check . # replaces black

  test:
    steps:
      - run: pip install -e ".[test]"
      - run: pytest tests/ -v --cov=src --cov-report=xml
      - run: python -m pytest tests/privacy/ -v # privacy invariant assertions

  build-push:
    # Same as TypeScript: docker build → trivy scan → push to registry
    # GPU workers use multi-stage build:
    #   Stage 1: python:3.12-slim (dependency install)
    #   Stage 2: nvidia/cuda:12.4-cudnn8-runtime-ubuntu22.04 (runtime)

  deploy-staging:
    # helm upgrade --install with -f values-staging.yaml
    # smoke test: /health/ready on GPU pod including CUDA device check
```

### 8.4 Browser Extension Pipeline

```yaml
name: extension-ci

jobs:
  lint-typecheck:
    - run: npm run lint
    - run: npm run typecheck

  test:
    - run: npm run test:unit
    - run: npm run test:privacy
      # Extension-specific invariants:
      #   - HMAC pseudonymization applied before any network transmission
      #   - Raw text never sent to Dissipate API (only hashes and tuples)
      #   - Local DP noise applied to behavioral features before sync

  build-package:
    - run: npm run build:extension
    - run: npm run package:crx # produces signed .crx for Chrome
    - run: npm run package:xpi # produces signed .xpi for Firefox
    - name: Upload build artifact
      uses: actions/upload-artifact@v4
      with:
        name: extension-${{ github.sha }}
        path: dist/

  submit-stores:
    # MANUAL GATE — requires human approval in GitHub Environments
    environment: extension-release
    steps:
      - name: Submit to Chrome Web Store
        run: node scripts/cws-publish.js
        env:
          CWS_CLIENT_ID: ${{ secrets.CWS_CLIENT_ID }}
          CWS_CLIENT_SECRET: ${{ secrets.CWS_CLIENT_SECRET }}
          CWS_REFRESH_TOKEN: ${{ secrets.CWS_REFRESH_TOKEN }}
      - name: Submit to Mozilla AMO
        run: node scripts/amo-publish.js
        env:
          AMO_JWT_ISSUER: ${{ secrets.AMO_JWT_ISSUER }}
          AMO_JWT_SECRET: ${{ secrets.AMO_JWT_SECRET }}
```

Store submission is always a manual gate. No extension update reaches users without an explicit human approval step in GitHub Environments, reducing the risk of a supply chain attack via an automated pipeline (per research 017, section 5).

---

## 9. Secrets Management

### 9.1 Architecture

Secrets are managed via the [External Secrets Operator (ESO)](https://external-secrets.io/) with a cloud KMS-backed secret store. No secret ever appears as a plain-text environment variable in a Pod spec, Helm values file, or Kubernetes manifest committed to source control.

```
Cloud KMS / AWS Secrets Manager / GCP Secret Manager
    |
    | ESO ClusterSecretStore (cluster-level, role-based access)
    |
    v
ExternalSecret (per namespace, per service)
    |  ESO reconciles and creates:
    v
Kubernetes Secret (in the target namespace)
    |
    | Mounted as a file in the container (not env var)
    v
Application reads secret from /etc/secrets/<secret-name>
```

The application reads secrets from mounted files at startup. If the secret file is absent, the application fails to start — this ensures misconfigured deployments fail visibly rather than running with empty credentials.

### 9.2 Secrets Inventory

| Secret Name                   | Contents                                                                    | Namespace(s)                                                                | Rotation                                         |
| ----------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------ |
| `timescaledb-credentials`     | `host`, `port`, `database`, `username`, `password`                          | `dissipate-ingestion`, `dissipate-workers`, `dissipate-api`, `dissipate-ml` | 90-day rotation via ESO + Secrets Manager        |
| `rabbitmq-credentials`        | `host`, `port`, `vhost`, `username`, `password`                             | `dissipate-ingestion`, `dissipate-workers`, `dissipate-api`, `dissipate-ml` | 90-day rotation                                  |
| `redis-ephemeral-credentials` | `host`, `port`, `auth_token`                                                | `dissipate-ingestion`, `dissipate-workers`, `dissipate-api`                 | 90-day rotation                                  |
| `redis-auth-credentials`      | `host`, `port`, `auth_token`                                                | `dissipate-api`                                                             | 90-day rotation                                  |
| `api-signing-key`             | 256-bit ECDSA private key for JWT signing                                   | `dissipate-api`                                                             | Annual rotation                                  |
| `hmac-key-platform-x`         | 256-bit HMAC key for pseudonymizing platform X identifiers                  | `dissipate-ingestion`                                                       | Annual rotation (per ADR/design doc section 9.9) |
| `hmac-key-platform-reddit`    | 256-bit HMAC key                                                            | `dissipate-ingestion`                                                       | Annual rotation                                  |
| `hmac-key-platform-facebook`  | 256-bit HMAC key                                                            | `dissipate-ingestion`                                                       | Annual rotation                                  |
| `ml-model-registry-auth`      | Username + password for private model registry (HuggingFace or self-hosted) | `dissipate-ml`                                                              | On-demand                                        |
| `ollama-api-key`              | Internal auth token for Ollama server access                                | `dissipate-workers`, `dissipate-ml`                                         | 90-day rotation                                  |
| `cloudflare-api-token`        | Cloudflare API token for DNS record management (Terraform only)             | `dissipate-observability` (CI use only)                                     | Annual rotation                                  |
| `grafana-admin-credentials`   | Grafana admin username + password                                           | `dissipate-observability`                                                   | 90-day rotation                                  |
| `spire-agent-join-token`      | SPIFFE/SPIRE agent bootstrap token                                          | All namespaces (DaemonSet)                                                  | Rotated on each agent restart                    |

### 9.3 HMAC Key Separation

HMAC pseudonymization keys are separated by platform. If one key is compromised, only pseudonyms for that platform are affected — the re-pseudonymization migration is bounded to one platform's data (per design doc section 9.9).

HMAC keys are injected as files at path `/etc/secrets/hmac/<platform>`. The application reads the appropriate key by platform name. No HMAC key is ever logged, traced, or returned in an API response — the CI privacy invariant test enforces this.

### 9.4 Sealed Secrets (Fallback for Self-Hosted)

For organizations deploying Dissipate in air-gapped or self-hosted environments without cloud KMS access, [Sealed Secrets](https://github.com/bitnami-labs/sealed-secrets) are provided as an alternative to ESO. Sealed Secrets encrypt Kubernetes Secret manifests with a controller-held key so that the encrypted manifest can be committed to source control safely. The unsealing key is held by the Sealed Secrets controller inside the cluster.

Self-hosted deployments use Sealed Secrets by default. Cloud deployments use ESO + cloud KMS.

---

## 10. Zero-Trust Network Security

### 10.1 Architecture Overview

```
Internet
    |
    | HTTPS (TLS 1.3)
    v
Cloudflare (CDN + WAF + DDoS mitigation)
    |
    | Proxied HTTPS → Kubernetes Ingress (TLS termination)
    v
Kubernetes Ingress Controller (NGINX or Traefik)
    |
    | HTTP (internal, within cluster)
    v
Service → Pod (within namespace)
    |
    | mTLS (SPIFFE/SPIRE SVIDs)
    v
Service → Pod (cross-namespace)
```

All pod-to-pod communication within and across namespaces is encrypted via mTLS. The plaintext hop between the Ingress Controller and the backend Service is within the cluster's overlay network and is within the mTLS perimeter.

### 10.2 SPIFFE/SPIRE

SPIFFE (Secure Production Identity Framework for Everyone) provides workload identity. SPIRE is the SPIFFE implementation used for Dissipate.

**Components deployed:**

- **SPIRE Server**: Single StatefulSet in `dissipate-observability`. Acts as the certificate authority for all workload identities. Uses Kubernetes node attestation.
- **SPIRE Agent**: DaemonSet on every node (CPU and GPU). Attests workloads via their Kubernetes service account and issues SVIDs (SPIFFE Verifiable Identity Documents).

**SVID format**: X.509 certificates with SPIFFE URI in the Subject Alternative Name field:

```
spiffe://dissipate.io/ns/dissipate-ingestion/sa/ingestion-service
spiffe://dissipate.io/ns/dissipate-workers/sa/ts-feature-worker
spiffe://dissipate.io/ns/dissipate-data/sa/timescaledb
```

**Registration entries**: Each service registers a SPIFFE entry mapping its Kubernetes service account to its SPIFFE ID. The SPIRE server issues short-lived X.509 SVIDs (default TTL: 1 hour) that are automatically rotated by the agent.

**mTLS enforcement**: A service mesh (Linkerd, preferred over Istio for lower overhead) injects sidecar proxies that terminate and initiate mTLS using SVID certificates. Application code does not manage TLS certificates directly.

**Why Linkerd over Istio**: Linkerd's data plane is written in Rust (`linkerd2-proxy`), consuming approximately 10× less memory than Envoy-based Istio sidecar proxies. At MVP scale on small nodes, this matters. Linkerd also provides automatic mTLS without custom policy configuration — all mesh traffic is mTLS by default.

### 10.3 External Traffic: Cloudflare

Cloudflare sits in front of all external-facing endpoints:

| Layer                   | Configuration                                                                                                                          |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| **DDoS mitigation**     | HTTP DDoS Attack Protection enabled on all proxied records; Magic Transit optional at Scale                                            |
| **Rate limiting**       | 1,000 req/min per IP; configurable per-endpoint rules for the ingestion API                                                            |
| **WAF**                 | OWASP Core Rule Set enabled; custom rules for known DDoS signatures                                                                    |
| **Bot challenge**       | Managed challenge (JS challenge / CAPTCHA) on unauthenticated endpoints                                                                |
| **TLS**                 | TLS 1.3 required; minimum TLS 1.2 with AEAD suites only; TLS 1.0/1.1 disabled (per design doc section 9.8)                             |
| **Geo-blocking**        | Optional; configurable per deployment. Not enabled by default — CIB researchers need global access                                     |
| **Cache**               | Only static extension assets and public campaign permalink content are cacheable. API responses are never cached at the CDN layer      |
| **"Under Attack" mode** | P1 incident response: activated manually via Cloudflare API. Forces CAPTCHA on all visitors to the ingestion and analyst API endpoints |

### 10.4 TLS Standards

Per design doc section 9.8 and ENISA recommendations:

- External: TLS 1.3 mandatory. TLS 1.2 permitted with AEAD suites only (`TLS_AES_128_GCM_SHA256`, `TLS_AES_256_GCM_SHA384`, `TLS_CHACHA20_POLY1305_SHA256`). No TLS 1.0 or 1.1.
- Internal mTLS: TLS 1.3 with mutual certificate authentication. Managed by Linkerd sidecar + SPIRE SVID.
- Key size: RSA-3072 minimum if RSA; ECDSA P-256 preferred.

---

## 11. Backup & Disaster Recovery

### 11.1 TimescaleDB

#### Backup Schedule

| Backup type            | Schedule           | Retention                                 | Tool                                                                           |
| ---------------------- | ------------------ | ----------------------------------------- | ------------------------------------------------------------------------------ |
| Base backup            | Daily at 02:00 UTC | 35 days (production), 7 days (staging)    | `pg_basebackup` to S3/GCS; or RDS automated snapshots                          |
| WAL streaming (PITR)   | Continuous         | 7 days of WAL retained                    | `pgBackRest` or `pg_basebackup` with WAL archive; or managed via RDS/Cloud SQL |
| Pre-migration snapshot | On-demand          | Retained until migration confirmed stable | Manual `pg_basebackup`                                                         |

#### Restore Procedure

1. Provision a new PostgreSQL instance from the Terraform module.
2. Restore from the most recent base backup.
3. Apply WAL segments from the archive to reach the desired point-in-time.
4. Validate: row count on `observations` and `events` hypertables; spot-check 10 rows from each; confirm TimescaleDB extension is active.
5. Update Kubernetes Secrets with new database endpoint.
6. Restart affected deployments.

#### RTO and RPO — TimescaleDB

| Metric                         | Target       | Notes                                                                                   |
| ------------------------------ | ------------ | --------------------------------------------------------------------------------------- |
| **RPO** (data loss)            | < 5 minutes  | WAL streaming provides near-continuous durability; worst case is the WAL flush interval |
| **RTO** (restore time)         | < 4 hours    | Restore from base backup + WAL replay; actual time depends on database size             |
| **Full restore time (MVP)**    | < 30 minutes | Database is small at MVP; backup restores quickly                                       |
| **Full restore time (Growth)** | 1–4 hours    | Restore grows with data volume; PITR replay adds time proportional to WAL volume        |

### 11.2 RabbitMQ

RabbitMQ at Growth stage runs as a 3-node quorum queue cluster. Quorum queues replicate messages across all 3 nodes before acknowledging the publisher. This means:

- Surviving a single node failure: no message loss (2 replicas remain).
- Surviving a double node failure: data on quorum queues is intact (1 replica, no new writes until quorum restored).
- Recovery from total cluster loss: messages in transit at the time of failure are lost. Messages already acknowledged are durable via the replicated log.

**RabbitMQ is not a primary data store.** Every observation processed by a RabbitMQ message is written to TimescaleDB before acknowledgment. A full RabbitMQ failure results in reprocessing delay, not data loss. Reprocessing reads from TimescaleDB and re-publishes to the appropriate queue (see ADR-004).

| Metric  | Target                                                                                           |
| ------- | ------------------------------------------------------------------------------------------------ |
| **RPO** | 0 for acknowledged messages (quorum durability); loss only for in-flight unacknowledged messages |
| **RTO** | < 15 minutes (cluster operator restarts pods; quorum re-forms automatically)                     |

### 11.3 Redis

Redis is split into two logical instances to separate expendable state from state that must survive a restart:

- **`redis-ephemeral`**: persistence **OFF** — Socket.IO adapter state, rate limit windows, score cache. All of these are expendable: the score cache is re-derived from TimescaleDB on cache miss, rate limit windows reset on failover (brief over-permissive window is acceptable), and Socket.IO clients reconnect automatically.
- **`redis-auth`**: persistence **ON** (`appendonly yes`, `appendfsync everysec`) — session tokens (httpOnly refresh cookies for analyst auth) and API key revocation sets. Without persistence, a Redis restart would invalidate all active analyst sessions, requiring every analyst to re-authenticate.

> **MVP note**: At MVP, a single Redis instance with `appendonly yes` and `appendfsync everysec` is acceptable. The write throughput penalty is manageable at MVP scale. Split into `redis-ephemeral` and `redis-auth` at Growth stage when ingestion volume makes AOF overhead significant.

Redis Sentinel (Growth) and Redis Cluster (Scale) provide availability. `redis-auth` must have persistence enabled at all stages.

| Metric                    | Target                                                                      | Notes                                           |
| ------------------------- | --------------------------------------------------------------------------- | ----------------------------------------------- |
| **RPO — redis-ephemeral** | All data expendable; loss is expected and acceptable                        | Score cache, rate windows, socket adapter state |
| **RPO — redis-auth**      | < 1 second (AOF `everysec`)                                                 | Session tokens and API key revocation sets      |
| **RTO**                   | < 5 minutes (Sentinel failover is automatic; cluster failover is automatic) |                                                 |

### 11.4 Backup Encryption

All backups are encrypted before storage:

- AES-256-GCM encryption applied to backup files before upload to S3/GCS.
- The Data Encryption Key (DEK) for backup files is wrapped by the cloud KMS CMK (envelope encryption per design doc section 9.8).
- Backup integrity verified by checksum after upload and before restore.

### 11.5 Restore Testing

Backup restore is tested quarterly on the staging environment:

1. Restore staging TimescaleDB from production backup (anonymized — staging is not a copy of production data).
2. Run full smoke test suite against restored instance.
3. Document actual RTO measured during the test.
4. Update RTO targets if actual times diverge from targets.

---

## 12. Multi-Region Considerations (Future)

### 12.1 Current Assumption

Dissipate is deployed to a single cloud region through the Growth stage. Multi-region deployment is deferred but designed to be incremental — no architectural decisions made at MVP should require full re-architecture to add a second region.

### 12.2 What Would Need to Change

| Component                   | Single-region (current)          | Multi-region change                                                                                                                                                                                                              |
| --------------------------- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **TimescaleDB**             | Single primary instance          | Add read replicas in additional regions for analytics workloads. Write region remains single (per ADR-002: single-node through Growth). Cross-region writes require Citus federation or application-level routing.               |
| **RabbitMQ**                | Single cluster in primary region | RabbitMQ Federation plugin enables messages to be forwarded between regional clusters. Publishers write to the local cluster; Federation moves messages to the appropriate processing region.                                    |
| **Redis**                   | Single cluster                   | Redis Cluster with cross-region replication for session tokens. Score cache remains regional — a cache miss in region B fetches from TimescaleDB in region A, adding latency but not incorrectness.                              |
| **Kubernetes**              | Single cluster                   | Independent clusters per region. Helm deploys the same chart to each. No multi-cluster mesh at MVP.                                                                                                                              |
| **Extension config pushes** | Served from single API           | CDN-backed (Cloudflare) config delivery is already multi-region by nature of Cloudflare's edge network. Extension selector updates and model weight pushes are CDN-cached and do not require database writes to be multi-region. |
| **DNS**                     | Single A/CNAME record            | Cloudflare Load Balancing + Health Checks routes users to the nearest healthy region.                                                                                                                                            |
| **Write routing**           | Not required (single region)     | Active-passive: all writes go to the primary region. Reads can be served from regional replicas. Failover promotes the secondary region to primary.                                                                              |

### 12.3 Design Decisions That Enable Incremental Multi-Region

- TimescaleDB read replicas are a PostgreSQL native feature — adding one requires no schema changes.
- RabbitMQ Federation is a plugin that can be enabled on an existing cluster without downtime.
- The Helm chart `values-production.yaml` can be extended with `region: eu-west-1` overrides without changing the chart templates.
- Cloudflare's CDN layer already provides geographic distribution of static assets and extension config.

---

## 13. Testing the Infrastructure

### 13.1 Terraform Plan Validation

Every pull request that modifies a Terraform file triggers a `terraform plan` in CI. The plan output is posted as a pull request comment for human review. The plan must succeed with no errors before merge.

````yaml
# .github/workflows/terraform-validate.yml
jobs:
  validate:
    steps:
      - run: terraform init
      - run: terraform validate
      - run: terraform fmt -check
      - run: terraform plan -out=tfplan
      - name: Comment plan on PR
        uses: actions/github-script@v7
        with:
          script: |
            const plan = fs.readFileSync('tfplan.txt', 'utf8');
            github.rest.issues.createComment({ body: '```\n' + plan + '\n```' });
````

`terraform apply` is never run in CI automatically. It requires a manual `workflow_dispatch` trigger with a named approver for staging, and a named approver + separate release tag for production.

### 13.2 Helm Chart Linting

```yaml
jobs:
  helm-lint:
    steps:
      - run: helm lint charts/dissipate -f charts/dissipate/values.yaml
      - run: helm lint charts/dissipate -f charts/dissipate/values-staging.yaml
      - run: helm lint charts/dissipate -f charts/dissipate/values-production.yaml
      - run: helm template dissipate charts/dissipate -f charts/dissipate/values-production.yaml | kubectl apply --dry-run=client -f -
        # Dry-run apply validates that generated manifests are valid Kubernetes resources
```

### 13.3 Smoke Tests Post-Deploy

Smoke tests run automatically after every deploy to staging and production. A failed smoke test triggers an automatic rollback via `helm rollback dissipate`.

| Smoke test                     | What it checks                                            | Pass criteria                                            |
| ------------------------------ | --------------------------------------------------------- | -------------------------------------------------------- |
| Health endpoint — all services | `GET /health/ready` on each service                       | All return 200 within 5s                                 |
| Ingestion roundtrip            | POST a synthetic observation to `/v1/ingest/observations` | Returns 202; message appears in `q.validate` within 5s   |
| RabbitMQ queue connectivity    | Management API lists all expected queues                  | All 12 queues present; no queue in error state           |
| TimescaleDB write test         | INSERT a synthetic event row; SELECT it back              | Row retrieved within 500ms; TimescaleDB extension active |
| Redis roundtrip                | SET + GET                                                 | Roundtrip < 5ms                                          |
| WebSocket connection           | Connect to WebSocket Gateway; receive CONNECTED frame     | Connection established within 2s                         |
| GPU pod readiness              | `GET /health/ready` on CLIP worker                        | Returns 200; response includes `cuda_available: true`    |

### 13.4 Infrastructure Integration Tests

Monthly infrastructure integration tests run against the staging environment:

```
1. Terminate all pods in dissipate-workers (simulate namespace failure)
   → Verify RabbitMQ messages queue without loss
   → Verify pods restart via Deployment controller
   → Verify queue depth returns to normal within 5 minutes

2. Terminate the primary TimescaleDB pod (StatefulSet)
   → Verify standby (if Multi-AZ) promotes within 60s
   → Verify services reconnect via pgBouncer
   → Verify no observation data loss (check event log count before/after)

3. Simulate RabbitMQ node failure (delete 1 of 3 StatefulSet pods)
   → Verify quorum queues continue serving
   → Verify the terminated pod rejoins the cluster within 2 minutes

4. Simulate SPIRE agent failure on one node
   → Verify affected pods receive new SVIDs from a different agent
   → Verify mTLS continues functioning
```

### 13.5 Chaos Engineering

Chaos experiments run monthly in staging using [Chaos Mesh](https://chaos-mesh.org/) or [Litmus Chaos](https://litmuschaos.io/):

| Experiment             | Target                                   | Frequency             | Expected outcome                                                                                   |
| ---------------------- | ---------------------------------------- | --------------------- | -------------------------------------------------------------------------------------------------- |
| Pod kill               | Random pod in `dissipate-workers`        | Weekly (staging only) | PDB prevents < min-available; service resumes within 60s                                           |
| Network partition      | `dissipate-ingestion` ↔ `dissipate-data` | Monthly               | Queue backpressure; graceful retry; no data loss                                                   |
| CPU stress             | All pods in `dissipate-ml`               | Monthly               | HPA scales up; GPU workers maintain < 5K queue depth                                               |
| Node failure           | Terminate a GPU node                     | Quarterly             | GPU pods reschedule on available GPU node; service resumes within 5 min (includes model load time) |
| TimescaleDB slow query | Inject 2-second query delay              | Monthly               | pgBouncer connection pool absorbs; API timeout with 503; alert fires                               |

Chaos results are documented in a monthly infrastructure health report. Experiments that reveal a new failure mode trigger an infrastructure issue with a fix deadline based on severity.

### 13.6 Privacy Invariant Tests (CI Blocker)

The following tests run on every push and block merge on failure. They are defined in design doc section 9.5 and re-stated here for completeness:

```yaml
privacy-invariant-test:
  - Assert no API endpoint leaks raw text
  - Assert no API endpoint leaks un-noised embeddings
  - Assert no API endpoint leaks HMAC keys
  - Assert dp_epsilon NOT NULL on all embeddings (DB assertion via test DB)
  - Assert pseudonymized identifiers on all API responses
  - Assert HMAC key never appears in environment variable inventory
  - Assert no secret value appears in Helm values files committed to source control
```

---

## 14. Dependencies

### 14.1 Upstream: What This Spec Depends On

| Dependency                                          | Document                                                | What it governs                                                                                                                    |
| --------------------------------------------------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| ADR-002: TimescaleDB Single-Node                    | `docs/decisions/002-timescaledb-single-node.md`         | Database provisioning strategy; Citus migration plan; chunk design rules; compress_after policy                                    |
| ADR-004: RabbitMQ over Kafka                        | `docs/decisions/004-rabbitmq-over-kafka.md`             | Message broker choice; scaling stages; queue topology; DLQ configuration; reprocessing strategy                                    |
| Design doc section 3 (Technology Stack)             | `docs/superpowers/specs/2026-05-17-dissipate-design.md` | All technology choices that this spec must deploy                                                                                  |
| Design doc section 13 (Scalability Roadmap)         | Same                                                    | MVP/Growth/Scale replica counts; when to upgrade each component                                                                    |
| Design doc section 14 (Infrastructure & Deployment) | Same                                                    | Original namespace list, HPA targets, Terraform modules, CI/CD pipeline                                                            |
| Research 011 (Scalability & Monetization)           | `docs/research/011-scalability-monetization.md`         | TimescaleDB and RabbitMQ scaling benchmarks and thresholds used to set HPA targets                                                 |
| Research 017 (Operational Security)                 | `docs/research/017-operational-security.md`             | DDoS mitigation architecture; Cloudflare configuration; incident response integration; SPIFFE/SPIRE motivation; attack surface map |

### 14.2 Downstream: What Depends on This Spec

Every component specification depends on this infrastructure spec to exist before any component can be deployed. Specifically:

| Component Spec          | Infrastructure dependency                                                                                      |
| ----------------------- | -------------------------------------------------------------------------------------------------------------- |
| Ingestion Service spec  | `dissipate-ingestion` namespace, TimescaleDB, RabbitMQ `ingest.raw` exchange, Redis rate limit store           |
| Analysis Workers spec   | `dissipate-workers` namespace, all `analysis.*` queues, TimescaleDB write access                               |
| Analyst API spec        | `dissipate-api` namespace, TimescaleDB read access via pgBouncer, Redis session store                          |
| WebSocket Gateway spec  | `dissipate-api` namespace, RabbitMQ `q.alert.push` queue, Redis socket.io adapter                              |
| Campaign Detection spec | `dissipate-workers` namespace, Campaign Consolidation Worker deployment, TimescaleDB `campaigns` table         |
| ML Workers spec         | `dissipate-ml` namespace, GPU node pool, NVIDIA Device Plugin, CLIP/Steganalysis queue bindings                |
| Observability spec      | `dissipate-observability` namespace, Prometheus scrape targets from all namespaces, DCGM exporter on GPU nodes |

No component spec should define its own Kubernetes resources, network policies, or resource quotas. All of these are defined here and referenced by component specs.

### 14.3 Versioning of This Spec

This spec versioned alongside the system design document. When ADRs are added or when a growth stage transition is completed, the affected sections of this spec are updated in the same pull request as the ADR or migration plan. The spec is not a static document — it tracks the current deployment state, not a future aspiration.

---

_End of Infrastructure & Deployment Spec — v1.0_
