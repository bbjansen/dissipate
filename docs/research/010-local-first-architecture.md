# 010 — Local-First Architecture: Validation & Technical Feasibility

**Date**: 2026-05-17
**Status**: Active
**Tags**: `local-first`, `browser`, `WASM`, `privacy`, `federated`, `tiered-consent`

---

## Context

Validation of Dissipate's three-tier operating model (local-only → server-sync → anonymous contribution) against academic research and current browser capabilities.

## Decision

Local-first architecture with tiered opt-in. The extension operates as a standalone product by default (Tier 1), with optional server sync (Tier 2) and anonymous data contribution (Tier 3).

## 1. Local-First Software Architecture

### Foundational Work

**Kleppmann et al. (Onward! 2019, Ink & Switch)** — "Local-First Software: You Own Your Data, in Spite of the Cloud"

- Established seven ideals: fast, multi-device, offline, collaboration, longevity, privacy, user control
- Directly applicable to Dissipate's model: local-first with optional cloud enhancement

### Production-Ready Sync Libraries

| Library                  | What it does                                         | Relevance to Dissipate                                                       |
| ------------------------ | ---------------------------------------------------- | ---------------------------------------------------------------------------- |
| **Automerge 2.0** (2023) | CRDT-based document sync, rewritten in Rust→WASM     | Could sync observation data between devices without a central server         |
| **cr-sqlite** (vlcn.io)  | Adds CRDT multi-writer replication to SQLite         | Enables local SQLite databases to merge conflict-free when syncing to server |
| **Automerge-Repo**       | Adds IndexedDB persistence + networking to Automerge | Ready-made persistence layer for browser-based local-first apps              |

### Key Finding

The local-first ecosystem has matured from research prototypes to production-ready libraries. CRDTs solve the multi-device sync problem without requiring a central authority.

## 2. In-Browser ML Inference

### Current State of the Art

| Technology                                  | Capability                                                                                     | Model size feasible | Latency                            |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------- | ---------------------------------- |
| **Transformers.js v3** (Hugging Face, 2024) | Sentence-transformer embeddings, text classification, feature extraction                       | < 150MB (quantized) | Sub-second                         |
| **ONNX Runtime Web** (Microsoft)            | Native ONNX models compiled to WASM, multi-threaded (SharedArrayBuffer + Web Workers), SIMD128 | < 150MB             | ~100ms for small models            |
| **WebGPU**                                  | GPU-accelerated inference in browser                                                           | Larger models       | Faster but limited browser support |

### Demonstrated in Extensions

**"NoPhish: Efficient Chrome Extension for Phishing Detection Using Machine Learning Techniques" (arXiv 2409.10547, Sept 2024)**

- Chrome extension running ML-based phishing detection client-side
- Demonstrates feasibility within strict memory/latency constraints
- Directly analogous to running bot detection in Dissipate's extension

### What Can Run In-Browser for Dissipate

| Task                                  | Model                                         | Feasible?                              |
| ------------------------------------- | --------------------------------------------- | -------------------------------------- |
| Text embeddings (sentence similarity) | `mxbai-embed-xsmall-v1` via Transformers.js   | Yes — ~30MB quantized, ~100ms          |
| Bot scoring (classification)          | Small MLP or decision tree via ONNX           | Yes — < 5MB, < 50ms                    |
| Anomaly detection (behavioral)        | Isolation forest or statistical methods in JS | Yes — pure JS, no model needed         |
| Perceptual hashing                    | pHash/dHash via Canvas API                    | Yes — pure JS, < 10ms                  |
| CLIP visual embeddings                | ViT-based model via ONNX                      | Marginal — ~100MB+, might be too heavy |
| Full steganalysis                     | SRNet/EfficientNet                            | No — needs GPU, server-side only       |

### Key Finding

Sentence-transformer embeddings run in-browser today. Lightweight bot detection and anomaly detection are demonstrated in Chrome extensions. This validates Tier 1's local analysis capabilities.

## 3. Tiered Consent and Opt-In Data Sharing

### Academic Frameworks

**Khalid, Ahmed & Kim (Sensors, 2023)** — "Enhancing Data Protection in Dynamic Consent Management Systems"

- Formalizes privacy definitions for dynamic consent
- Uses differential privacy, decentralization, and zero-knowledge proofs
- Proposes decentralized Data Controller architecture
- Applicable: Dissipate's tiered model is a form of dynamic consent

**Choice architecture applied to consent** — Schwartz (2004); Iyengar & Lepper (2000); Korff & Böhme (SOUPS 2014)

- Choice overload research shows more options increase regret and reduce satisfaction; Korff & Böhme demonstrate this holds specifically for privacy decisions
- Tiered consent increases perceived control but friction scales with the number of choices
- Implication: keep tier selection simple (3 clear choices, not a complex matrix)

### Data Cooperatives

**Petreski & Cheong (ICIS 2024)** — "Data Cooperatives: A Conceptual Review"

- Five defining characteristics: cooperativism, data-subject-centeredness, subversiveness, collective action, fiduciary responsibility
- Dissipate's community model is effectively a data cooperative — users collectively pool data for public benefit
- Note: Fink (Internet Policy Review, 2024) provides a brief glossary entry on data cooperatives — a separate, shorter work

**arXiv 2504.10058 (April 2025)** — "Data Cooperatives: Democratic Models for Ethical Data Stewardship"

- Cooperative structures where members pool data and govern it democratically
- Applicable: Dissipate's gamification + community governance model

### Key Finding

Tiered consent is a validated approach. Dissipate's model aligns with the emerging "data cooperative" framework — users collectively control shared data with fiduciary responsibility. Keep tier selection to 3 clear choices to minimize friction.

## 4. Local Differential Privacy at the Edge

### Production Deployments

| System     | Deployer        | Epsilon            | What it protects                                  |
| ---------- | --------------- | ------------------ | ------------------------------------------------- |
| **RAPPOR** | Google (Chrome) | Various            | Categorical telemetry (homepage URLs, crash data) |
| **LDP**    | Apple           | 2-8 per collection | Emoji usage, Safari domains, typing data          |
| **Nebula** | Brave (2024)    | Tunable            | Browser analytics                                 |

### Brave's Nebula — Most Relevant

**Brave Research (2024)** — "Nebula: Efficient, Private and Accurate Histogram Estimation"

- Authors from Brave, Inria, Université de Montpellier, Imperial College London
- Sample-and-threshold DP with cryptographic thresholding
- Client submission: 0.0036 seconds, 0.0016 MB
- **Achieves 88% better utility than existing LDP deployments** on Census data
- Avoids pure LDP's utility penalty using cryptographic thresholding
- Open-source implementation available

### Utility Comparison

| Approach                      | Privacy                 | Utility  | Complexity |
| ----------------------------- | ----------------------- | -------- | ---------- |
| No DP                         | None                    | Full     | Low        |
| Central DP (server-side)      | Moderate (trust server) | High     | Low        |
| Pure LDP (client-side)        | Strong (no trust)       | Low      | Medium     |
| **Nebula (crypto threshold)** | **Strong**              | **High** | **Medium** |

### Key Finding

Pure LDP has significantly worse utility than central DP. Brave's Nebula achieves a practical middle ground — strong privacy with high utility. Dissipate should consider the Nebula approach for Tier 3 anonymous contributions rather than naive LDP.

## 5. Browser-Based SQLite and Local Storage

### Current State

**Official SQLite WASM** (sqlite.org, Chrome blog 2022-2024)

- SQLite compiled to WASM using OPFS (Origin Private File System) for persistence
- Highest OPFS performance among implementations, especially for batch operations

**wa-sqlite** (rhashimoto, v1.0 July 2024)

- OPFSCoopSyncVFS handles databases exceeding 1GB with stable performance
- Memory mode completes benchmark scripts in ~70ms

**Notion's SQLite WASM migration (2024)**

- Migrated from IndexedDB to SQLite WASM + OPFS
- **20% faster page navigation** across all modern browsers
- Runs in Web Workers to avoid main-thread blocking

**PowerSync (May 2026 update)**

- JSPI (WebAssembly JavaScript Promise Integration) in Chrome 137+ eliminates Asyncify need
- IDBBatchAtomicVFS degrades past 100MB; OPFSCoopSyncVFS does not

### Recommendation for Dissipate

| Feature               | Technology                                                 |
| --------------------- | ---------------------------------------------------------- |
| Local storage engine  | SQLite WASM + OPFS (via wa-sqlite or official SQLite WASM) |
| Runs in               | Web Worker (not main thread)                               |
| Max practical DB size | 1GB+ (OPFSCoopSyncVFS)                                     |
| Sync to server        | cr-sqlite for CRDT-based merge, or custom sync via API     |
| Fallback              | IndexedDB for browsers without OPFS support                |

### Key Finding

SQLite WASM + OPFS is production-ready for analytical workloads. Notion proves it at scale. Dissipate's local tier can run full SQL queries (joins, aggregations, window functions) against locally stored observations.

## 6. Decentralized/Federated Threat Intelligence

### MISP — The Proven Model

**MISP (Malware Information Sharing Platform)**

- Peer-to-peer replication of threat intelligence databases
- Federated instances without central authority
- Proven governance models (centralized, decentralized, hybrid)

### Federated Learning for CTI

**LUUNU (ResearchGate, 2022)** — "Blockchain, MISP, Model Cards and Federated Learning Enabled CTI Sharing"

- Combines MISP storage + blockchain provenance + federated learning
- ML models for network attack detection without exposing raw telemetry
- Raw data stays local; only model updates are shared

**BlockIntelChain (Nature Scientific Reports, 2025)**

- Hybrid PoS consensus with reputation-based validator selection
- Federated learning on edge nodes; only model updates shared

### Key Finding

Federated threat intelligence is viable: raw data stays local, aggregated signals (model updates, IoC hashes, statistical summaries) are shared. This validates Dissipate's Tier 3 model — anonymous contributions can take the form of aggregated signals rather than raw observations, further protecting privacy.

## Implications for Dissipate's Three-Tier Model

### Validation Summary

| Tier                               | Validated by                                                                           | Feasibility           |
| ---------------------------------- | -------------------------------------------------------------------------------------- | --------------------- |
| **Tier 1: Local-only**             | SQLite WASM (Notion), Transformers.js, Chrome extension ML papers                      | **Production-ready**  |
| **Tier 2: Server sync**            | cr-sqlite CRDTs, Automerge 2.0, local-first literature                                 | **Production-ready**  |
| **Tier 3: Anonymous contribution** | Brave Nebula, MISP federation, data cooperative literature, federated learning for CTI | **Validated pattern** |

### Architectural Recommendations

1. **Local storage**: SQLite WASM + OPFS in a Web Worker
2. **Local ML**: Transformers.js (ONNX Runtime Web) for embeddings + classification
3. **Sync mechanism**: cr-sqlite for CRDT merge, or custom API sync with conflict resolution
4. **Privacy for Tier 3**: Brave Nebula-style crypto thresholding over naive LDP
5. **Consent UX**: Three clear choices on install, changeable anytime (per tiered consent research)
6. **Governance framing**: Position Dissipate's community as a data cooperative

### Privacy Properties by Tier

| Property                     | Tier 1            | Tier 2                 | Tier 3                  |
| ---------------------------- | ----------------- | ---------------------- | ----------------------- |
| Data leaves device           | No                | Yes (user's data)      | Yes (anonymized)        |
| Server sees raw observations | No                | Yes (pseudonymized)    | No (aggregated signals) |
| GDPR data controller         | No                | Yes                    | Partial (aggregated)    |
| Platform can detect          | No (zero traffic) | Minimal (sync traffic) | Minimal (batch uploads) |
| User value                   | Personal analysis | + Global intelligence  | + Community perks       |

## Sources

- [Kleppmann et al. — Local-First Software (Ink & Switch)](https://www.inkandswitch.com/essay/local-first/)
- [Peritext: CRDT for Rich Text (CSCW 2022)](https://www.inkandswitch.com/peritext/)
- [JSON CRDTs with Move Operations (arXiv 2311.14007)](https://arxiv.org/abs/2311.14007)
- [Automerge 2.0](https://automerge.org/blog/automerge-2/)
- [cr-sqlite (vlcn.io)](https://github.com/vlcn-io/cr-sqlite)
- [Transformers.js v3 (Hugging Face)](https://huggingface.co/blog/transformersjs-v3)
- [ONNX Runtime Web (Microsoft)](https://onnxruntime.ai/docs/tutorials/web/)
- [Chrome Extension Phishing Detection (arXiv 2409.10547)](https://arxiv.org/html/2409.10547v1)
- [Bot Detection with Deep Learning (Springer 2023)](https://link.springer.com/article/10.1007/s00521-023-08352-z)
- [Dynamic Consent with DP (PMC 2023)](https://pmc.ncbi.nlm.nih.gov/articles/PMC10490780/)
- [Data Cooperatives Review (ICIS 2024)](https://aisel.aisnet.org/icis2024/lit_review/lit_review/15/)
- [Data Cooperatives: Democratic Models (arXiv 2504.10058)](https://arxiv.org/html/2504.10058v1)
- [DPrio (PoPETs 2023)](https://petsymposium.org/popets/2023/popets-2023-0086.pdf)
- [Nebula: Brave's DP Analytics](https://brave.com/research/nebula/)
- [Apple LDP at Scale](https://docs-assets.developer.apple.com/ml-research/papers/learning-with-privacy-at-scale.pdf)
- [SQLite WASM + OPFS (Chrome)](https://developer.chrome.com/blog/sqlite-wasm-in-the-browser-backed-by-the-origin-private-file-system)
- [SQLite Persistence on the Web (PowerSync 2026)](https://powersync.com/blog/sqlite-persistence-on-the-web)
- [Notion SQLite WASM Migration](https://www.notion.com/blog/how-we-sped-up-notion-in-the-browser-with-wasm-sqlite)
- [MISP Platform](https://www.misp-project.org/)
- [LUUNU: Blockchain + MISP + FL (ResearchGate 2022)](https://www.researchgate.net/publication/362897262)
- [BlockIntelChain (Nature 2025)](https://www.nature.com/articles/s41598-025-29152-6_reference.pdf)
- [MISP Management Models (ECCWS 2024)](https://papers.academic-conferences.org/index.php/eccws/article/view/3536)
