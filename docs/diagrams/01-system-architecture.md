# System Architecture

This document presents four diagrams covering the high-level system topology, the three-tier consent model, the Kubernetes deployment structure, and the data flywheel that drives Dissipate's growth.

---

## High-Level System Overview

A C4-style context diagram showing all major system components and the primary data flows between them. The browser extension is the sole point of data collection; all processing flows inward to the server pipeline or remains on-device for Tier 1 users.

```mermaid
flowchart LR
    subgraph UserDevice["User's Device"]
        subgraph Extension["Browser Extension"]
            CS["Content Script"]
            WW["Web Worker"]
            SQLite["SQLite WASM\n(OPFS)"]
        end
    end

    subgraph SocialPlatforms["Social Media Platforms (External)"]
        SM["X/Twitter · Reddit\nTelegram · Facebook\nBluesky · Mastodon"]
    end

    subgraph APIServer["Dissipate API Server (NestJS)"]
        Ingest["Ingestion API"]
        WSGateway["WebSocket Gateway"]
        DashAPI["Dashboard API"]
    end

    subgraph MQ["RabbitMQ"]
        Exchanges["topic exchanges\ningest.raw · ingest.valid\nanalysis.ready · analysis.complete\nalerts.trigger"]
    end

    subgraph TSWorkers["TypeScript Workers"]
        Valid["Validation"]
        Dedup["Deduplication"]
        Trust["Trust Scoring"]
        FeatTS["Graph · URL · Temporal\nCognitive Tuple"]
    end

    subgraph PyWorkers["Python Workers (GPU)"]
        CLIP["CLIP Embeddings"]
        Stego["Stego Detection"]
        MLScore["ML Scoring"]
        LLMWorker["LLM Enrichment"]
    end

    subgraph DB["PostgreSQL + TimescaleDB + pgvector"]
        Events["events hypertable"]
        Obs["observations hypertable"]
        Accounts["accounts · edges\ncampaigns · embeddings"]
    end

    subgraph Cache["Redis"]
        ScoreCache["Score Cache"]
        PubSub["Pub/Sub Channels"]
    end

    subgraph LLMProviders["LLM Providers (External)"]
        Anthropic["Anthropic Claude API\n(dev / fallback)"]
        Ollama["Ollama self-hosted\n(production GPU)"]
    end

    SM -->|"DOM feed data"| CS
    CS -->|"RawObservation"| WW
    WW -->|"processed observation"| SQLite
    WW -->|"Tier 2/3: pseudonymized\nobservations (HTTPS)"| Ingest

    Ingest --> MQ
    MQ --> TSWorkers
    MQ --> PyWorkers
    TSWorkers --> DB
    PyWorkers --> DB
    TSWorkers --> Cache
    PyWorkers --> LLMProviders

    TSWorkers & PyWorkers -->|"alert.{type}.{severity}"| MQ
    MQ -->|"q.alert.push"| WSGateway
    Cache -.->|"socket.io adapter\n(multi-pod fan-out only)"| WSGateway
    WSGateway -->|"ScorePushbackDto\n(WebSocket)"| Extension

    DashAPI -->|"campaign / analyst data"| DB
```

---

## Three-Tier Consent Model

A flowchart showing how a user progresses through consent tiers and exactly what data is transmitted at each level. Users begin at Tier 1 with zero network traffic to Dissipate and can opt in to higher tiers at any time.

```mermaid
flowchart TD
    Install["User installs extension"]

    subgraph T1["Tier 1 — Local-Only (default)"]
        direction LR
        CS1["Content Script\ncollects feed items"]
        WW1["Web Worker\npseudonymize · hash · embed · score"]
        DB1["SQLite WASM\n(OPFS)"]
        Dash1["Personal Dashboard\n(local only)"]
        CS1 --> WW1 --> DB1 --> Dash1
    end

    subgraph T2["Tier 2 — Server Sync (free account)"]
        direction LR
        WW2["Web Worker\n(same pipeline as Tier 1)"]
        Delta["Delta Sync\nbatched every 15 min"]
        API2["Dissipate API\n/v1/ingest/observations"]
        Analysis2["Analysis pipeline\n+ campaign detection"]
        Push2["Score Pushback\nWebSocket → extension"]
        WW2 --> Delta --> API2 --> Analysis2 --> Push2 --> WW2
    end

    subgraph T3["Tier 3 — Anonymous Contribution (free account)"]
        direction LR
        WW3["Web Worker\n(same pipeline as Tier 1)"]
        Agg["Aggregate signals\nNebula cryptographic\nthresholding"]
        API3["Dissipate API\n/v1/ingest/signals"]
        Pop["Population-level\nanalytics only"]
        WW3 --> Agg --> API3 --> Pop
    end

    NoData["Zero Dissipate\nnetwork traffic"]
    PseudObs["Pseudonymized\nobservations only\n(HMAC IDs, DP-noised features)"]
    AggOnly["Aggregated signals only\nServer cannot reconstruct\nindividual feeds"]

    Install --> T1
    T1 --> NoData
    T1 -->|"user opts in"| T2
    T1 -->|"user opts in"| T3
    T2 --> PseudObs
    T3 --> AggOnly
```

---

## Monorepo / Deployment Architecture

The Kubernetes deployment is split across four namespaces to provide isolation between concerns: API traffic, data stores, GPU-heavy ML workloads, and observability. Browser extension clients connect from outside the cluster.

```mermaid
flowchart LR
    subgraph External["External Clients"]
        Browsers["Browser Extensions\n(millions of clients)"]
        Analysts["Dashboard Users\n(analysts / researchers)"]
    end

    subgraph Ingress["Ingress / Load Balancer"]
        LB["NGINX / Cloud LB\nTLS termination"]
    end

    subgraph Core["K8s Namespace: core"]
        APIPod["api pod\nNestJS HTTP + guards"]
        WorkerPod["worker pod\nTS feature workers"]
        WSPod["websocket-gateway pod\nSocket.IO + Redis adapter"]
        DashFE["dashboard-frontend pod\nReact SPA"]
    end

    subgraph Data["K8s Namespace: data"]
        PG["PostgreSQL\n+ TimescaleDB\n+ pgvector"]
        Redis["Redis\ncache + pub/sub"]
        RMQ["RabbitMQ\ntopic exchanges + DLQs"]
    end

    subgraph ML["K8s Namespace: ml"]
        PyCPU["Python CPU workers\nML scoring · LLM enrichment"]
        PyGPU["Python GPU workers\nCLIP · Stego (SRNet)"]
    end

    subgraph Monitoring["K8s Namespace: monitoring"]
        Prom["Prometheus"]
        Grafana["Grafana"]
        OtelCol["OpenTelemetry Collector"]
    end

    Browsers -->|"HTTPS POST /v1/ingest\nWSS /gateway"| LB
    Analysts -->|"HTTPS /v1/dashboard"| LB
    LB --> APIPod
    LB --> WSPod

    APIPod --> RMQ
    APIPod --> PG
    APIPod --> Redis

    RMQ --> WorkerPod
    RMQ --> PyCPU
    RMQ --> PyGPU

    WorkerPod --> PG
    WorkerPod --> Redis
    WorkerPod -->|"alert.{type}.{severity}"| RMQ
    PyCPU --> PG
    PyCPU -->|"alert.{type}.{severity}"| RMQ
    PyGPU --> PG

    RMQ -->|"q.alert.push"| WSPod
    Redis -.->|"socket.io adapter\n(multi-pod fan-out only)"| WSPod
    WSPod -->|"WebSocket push"| Browsers

    Core --> Prom
    Data --> Prom
    ML --> Prom
    Prom --> Grafana
    Core -->|"traces (OTLP)"| OtelCol
    Data -->|"traces (OTLP)"| OtelCol
    ML -->|"traces (OTLP)"| OtelCol
    OtelCol --> Grafana
```

---

## Data Flywheel

The virtuous cycle that drives Dissipate's growth: every consumer install is a potential sensor, and every sensor improves the models that create more value for consumers. The cycle compounds as the contributor base grows.

```mermaid
flowchart LR
    Install["Install extension\nTier 1 — zero friction\nno account required"]
    LocalValue["Local value demonstrated\nbot scores · feed health\ncoordination alerts"]
    OptIn["User opts into\nTier 2 or Tier 3\naccount created"]
    ObsFlow["Pseudonymized observations\nor aggregated signals\nflow to server"]
    BetterModels["More data\nbetter models\nbetter detection"]
    BetterScores["Improved local scores\npushed back to extension\n(WebSocket)"]
    MoreInstalls["More installs\nword-of-mouth\npublications"]

    Install --> LocalValue
    LocalValue --> OptIn
    OptIn --> ObsFlow
    ObsFlow --> BetterModels
    BetterModels --> BetterScores
    BetterScores --> MoreInstalls
    MoreInstalls --> Install
```

---

## HMAC Key Lifecycle & Envelope Encryption

HMAC pseudonymization is the privacy backbone: compromise of a HMAC key renders all pseudonyms linkable to real identities — a GDPR Article 33 breach. Keys are managed via envelope encryption (DEK → KEK → Master Key in HSM) and injected at runtime via Kubernetes Secrets. The extension generates and holds its own local HMAC key; it is never transmitted to the server.

```mermaid
flowchart TD
    subgraph ExtDevice["Extension (User Device)"]
        LocalKey["Local HMAC key\ngenerated by CSPRNG\nnever leaves device"]
        HMAC_EXT["HMAC-SHA256(author_id, local_key)\n→ pseudonym\nstored in SQLite WASM"]
    end

    subgraph KMS["Cloud KMS / HashiCorp Vault"]
        MasterKey["Master Key\nHSM hardware root of trust"]
        KEK["Key Encryption Key (KEK)\nAES-256-GCM\nprotected by Master Key"]
        DEK["Data Encryption Key (DEK)\nAES-256-GCM\nrotated per data partition\nencrypted by KEK"]
    end

    subgraph K8s["Kubernetes (server-side)"]
        K8sSecret["K8s Secret\nDEK mounted as file\nnever as env var"]
        ServerApp["NestJS API\nreads DEK at startup\nHMAC-SHA256(ids, DEK)"]
    end

    subgraph Rotation["HMAC Key Rotation Procedure"]
        GenNew["1. Generate new DEK\nvia CSPRNG"]
        RePseudo["2. Re-pseudonymize all\nstored identifiers\nin background migration"]
        Verify["3. Verify new pseudonyms\nintegrity check"]
        RetireOld["4. Retire old DEK\ndelete from KMS"]
    end

    subgraph CI["CI Enforcement (privacy invariant)"]
        CITest1["Assert HMAC key absent\nfrom all API responses"]
        CITest2["Assert HMAC key not\nin environment variables"]
    end

    LocalKey --> HMAC_EXT
    MasterKey -->|"protects"| KEK
    KEK -->|"encrypts"| DEK
    DEK -->|"sealed in"| K8sSecret
    K8sSecret -->|"mounted at runtime"| ServerApp

    GenNew --> RePseudo --> Verify --> RetireOld

    ServerApp -.->|"annual rotation\nor on compromise"| Rotation
    ServerApp -.->|"blocks merge on failure"| CI
```
