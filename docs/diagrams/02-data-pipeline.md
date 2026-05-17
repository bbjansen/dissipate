# Data Pipeline & Processing

This document presents four diagrams covering the browser extension's internal processing pipeline, the server-side ingestion flow, the three-lane retrieval architecture used for analyst queries, and the full RabbitMQ topology.

---

## Browser Extension Internal Architecture

Every feed item observed by a content script passes through a nine-step on-device processing pipeline before being written to local SQLite. Raw text and media are discarded after processing; only derived fingerprints, scores, and pseudonymized identifiers are persisted.

```mermaid
flowchart TD
    DOM["Tab — Content Script\nDOM MutationObserver"]

    subgraph Adapt["Platform Adapter"]
        Ext["extractObservation(element)\nRawObservation"]
    end

    Port["Message port →\nBackground Service Worker"]

    subgraph WW["Web Worker — Processing Pipeline"]
        P1["1. Pseudonymize\nHMAC-SHA256 on author/post IDs\nlocal key — never transmitted"]
        P2["2. DP noise\nLaplace mechanism on behavioral\nfeatures (posting freq, timing)"]
        P3["3. Perceptual hash\npHash + dHash via Canvas API\n< 10 ms"]
        P4["4. Text embedding\nmxbai-embed-xsmall-v1\nTransformers.js · ~ 100 ms · 30 MB\n+ DP noise on embedding"]
        P5["5. Bot scoring\nMLP classifier via ONNX Runtime Web\n< 50 ms · < 5 MB\nfeatures: age · ratio · regularity"]
        P6["6. Cognitive tuple\nWHO / WHAT / WHOM\nCITING / SENTIMENT\nregex + heuristics (in-flight)"]
        P7["7. Coordination checks\nco-timing: same content ≤ 30 s\nco-URL: 3+ authors in 1 h\ntext-hash match across authors"]
        P8["8. Stego triage\nstatistical anomaly flags on media\nstego_flag · stego_score"]
        P9["9. Write to SQLite WASM\nvia OPFS (OPFSCoopSyncVFS)\npersisted observation"]
    end

    Discard["Raw text discarded\nMedia discarded\nOnly fingerprints retained"]
    Sync["If Tier 2/3:\ndelta sync to server\nbatched — configurable interval"]
    Local["Local dashboard\nbot scores · feed health\ncoordination alerts"]

    DOM -->|"feed item mutations"| Adapt
    Adapt -->|"RawObservation"| Port
    Port --> P1
    P1 --> P2 --> P3 --> P4 --> P5 --> P6 --> P7 --> P8 --> P9

    P4 --> Discard
    P9 --> Local
    P9 -->|"pseudonymized\nobservation"| Sync
```

---

## Server Ingestion Pipeline

HTTP observations from extensions enter through the NestJS API, are published to RabbitMQ, then fan out across TypeScript and Python workers for parallel feature extraction. Score updates are pushed back to connected extensions via Redis pub/sub and WebSocket.

```mermaid
flowchart LR
    Ext["Extension\nHTTPS POST\n/v1/ingest/observations"]

    subgraph API["NestJS API (core namespace)"]
        Guard["ApiKeyGuard\ntier · rate limit · quota"]
        Pipe["ValidationPipe\nclass-validator IngestObservationDto"]
        Ctrl["IngestionController\n.submit()"]
    end

    subgraph EarlyWorkers["In-process workers (NestJS, before fan-out)"]
        Valid["Validation Worker\nschema check · rate limit\nconsumes: ingest.raw\nmalformed → DLQ"]
        Dedup["Deduplication Worker\nUPSERT observations\nincrement collector_count\nconsumes: ingest.valid · publishes → analysis.ready"]
        Trust["Trust Scoring Worker\nFLTrust validation\nupdates collector.trust_score\nconsumes: ingest.valid (parallel with Dedup)\ndoes NOT publish to analysis.ready"]
    end

    subgraph FanOut["Fan-out — analysis.ready exchange (triggered by Dedup)"]
        GW["Graph Edge Worker (TS)\nreplies · reposts · co-timing\nco-URL · co-hashtag → edges"]
        URL["URL Resolution Worker (TS)\nresolve shortened URLs\n25 req/s rate limited"]
        Temp["Temporal Feature Worker (TS)\ninter-post intervals\nburst detection (z-score + IQR)"]
        Cog["Cognitive Tuple Worker (TS)\nWHO/WHAT/WHOM/CITING\nSENTIMENT refinement"]
        CLIPw["CLIP Worker (Python · GPU)\nViT-B/32 embeddings\nfor media fingerprints"]
        Stegw["Stego Worker (Python · GPU)\nSRNet / EfficientNet inference\nstego_flag · stego_score"]
        MLw["ML Scoring Worker (Python)\naccount automation score\ncontent clustering"]
        LLMw["LLM Enrichment Worker\nnarrative_category · valence\ntone · key_claims (async)"]
    end

    Campaign["Campaign Consolidation\ncluster → campaign object\nevidenced · scored · lifecycle"]
    PG["PostgreSQL\n+ TimescaleDB + pgvector"]
    Redis["Redis\nscore cache · socket.io adapter"]
    AlertEx["alerts.trigger exchange\nrouting key: alert.{type}.{severity}"]
    AlertQ["q.alert.push\ndurable · DLQ-protected"]
    WSGw["WebSocket Gateway\nconsumes q.alert.push\nSocket.IO + redis-adapter"]
    ExtPush["Extension receives\nScorePushbackDto\nbot score · campaign alert"]

    Ext --> Guard --> Pipe --> Ctrl
    Ctrl -->|"ingest.raw exchange"| Valid
    Valid -->|"ingest.valid"| Dedup
    Valid -->|"ingest.valid (parallel)"| Trust
    Dedup -->|"analysis.ready"| FanOut

    GW --> PG
    URL --> PG
    Temp --> PG
    Cog --> PG
    CLIPw --> PG
    Stegw --> PG
    MLw --> PG
    LLMw --> PG

    FanOut --> Campaign --> PG
    GW & MLw & Campaign -->|"alert.{type}.{severity}"| AlertEx
    AlertEx --> AlertQ --> WSGw
    WSGw -.->|"multi-pod fan-out only"| Redis
    WSGw -->|"WebSocket push"| ExtPush
```

---

## Three-Lane Retrieval Architecture

Analyst queries are decomposed into three parallel retrieval sub-queries targeting different index types, merged, then reranked using Maximal Marginal Relevance to produce a diverse, relevant result set rather than 50 near-identical copies of the same bot post.

```mermaid
flowchart TD
    Query["Analyst query input\ne.g. 'Show me accounts\npushing election fraud\nnarratives in Spanish'"]
    Intent["Intent classification\ndecompose into 3 sub-queries\nweighted by query type"]

    subgraph Lane1["Lane 1 — Dense / Semantic  (weight: 0.2 for CIB)"]
        Vec["pgvector HNSW ANN search\nembeddings.embedding\nmedia_fingerprints.clip_embedding\naccounts.profile_embedding"]
    end

    subgraph Lane2["Lane 2 — Lexical  (weight: 0.3 for CIB)"]
        Trgm["pg_trgm GIN\nobservations.text_excerpt\nhashtags[] · urls[] arrays"]
    end

    subgraph Lane3["Lane 3 — Symbolic  (weight: 0.5 for CIB)"]
        BTree["B-tree indexes\nplatform · author_id · obs_type\nobserved_at · coordination_score\ncascade_root_id"]
    end

    Merge["Merge results\nweighted score combination\nacross all three lanes"]
    MMR["MMR Reranking\nMaximal Marginal Relevance\nscore(d) = λ·relevance - (1-λ)·max_sim\ndefault λ = 0.7"]
    Results["Analyst result set\ndiverse cross-section\nof campaign evidence"]

    Query --> Intent
    Intent --> Lane1
    Intent --> Lane2
    Intent --> Lane3
    Lane1 --> Merge
    Lane2 --> Merge
    Lane3 --> Merge
    Merge --> MMR --> Results
```

---

## RabbitMQ Topology

The full exchange, queue, and routing-key topology. All exchanges are topic type; each queue has its own dead-letter configuration — three retries with exponential backoff, then routed to the quarantine queue for manual inspection.

```mermaid
flowchart LR
    Ext["Extension / Agent\nPOST /v1/ingest"]

    subgraph ExIngestRaw["Exchange: ingest.raw (topic)"]
        IR["routing key:\n{platform}.{tier}\ne.g. x_twitter.tier2"]
    end

    subgraph ExIngestValid["Exchange: ingest.valid (topic)"]
        IV["routing key:\n{platform}.{tier}"]
    end

    subgraph ExAnalysisReady["Exchange: analysis.ready (topic)"]
        AR["routing key:\n{platform}.{analysis_stage}\ne.g. reddit.graph_edges"]
    end

    subgraph ExAlerts["Exchange: alerts.trigger (topic)"]
        AT["routing key:\nalert.{type}.{severity}\ne.g. alert.campaign.high"]
    end

    subgraph ExDLX["Exchange: *.dlx (dead-letter)"]
        DL["3 retries + exp backoff\nthen → quarantine"]
    end

    QValidate["q.validate\nbinds: ingest.raw.#"]
    QDedup["q.dedup\nbinds: ingest.valid.#"]
    QTrust["q.trust_score\nbinds: ingest.valid.#"]
    QGraph["q.feature.graph\nbinds: analysis.ready.*.graph_edges"]
    QURL["q.feature.url\nbinds: analysis.ready.*.url_resolution"]
    QTemp["q.feature.temporal\nbinds: analysis.ready.*.temporal"]
    QCog["q.feature.cognitive\nbinds: analysis.ready.*.cognitive"]
    QCLIP["q.feature.clip\nbinds: analysis.ready.*.clip\n(Python · GPU)"]
    QStego["q.feature.stego\nbinds: analysis.ready.*.stego\n(Python · GPU)"]
    QML["q.feature.ml_score\nbinds: analysis.ready.*.ml_score\n(Python)"]
    QLLM["q.feature.llm\nbinds: analysis.ready.*.llm"]
    QAlert["q.alert.push\nbinds: alerts.trigger.#"]
    QQuarantine["q.quarantine\nmanual inspection"]

    Ext --> ExIngestRaw
    ExIngestRaw --> QValidate
    QValidate -->|"valid"| ExIngestValid
    ExIngestValid --> QDedup
    ExIngestValid --> QTrust
    QDedup -->|"deduped"| ExAnalysisReady
    ExAnalysisReady --> QGraph
    ExAnalysisReady --> QURL
    ExAnalysisReady --> QTemp
    ExAnalysisReady --> QCog
    ExAnalysisReady --> QCLIP
    ExAnalysisReady --> QStego
    ExAnalysisReady --> QML
    ExAnalysisReady --> QLLM
    QGraph -->|"scores ready"| ExAlerts
    QML -->|"scores ready"| ExAlerts
    ExAlerts --> QAlert

    QValidate -->|"nack after 3 retries"| ExDLX
    QDedup -->|"nack after 3 retries"| ExDLX
    QTrust -->|"nack after 3 retries"| ExDLX
    QGraph -->|"nack after 3 retries"| ExDLX
    QCLIP -->|"nack after 3 retries"| ExDLX
    QStego -->|"nack after 3 retries"| ExDLX
    ExDLX --> QQuarantine
```
