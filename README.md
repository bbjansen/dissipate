# Dissipate

Open-source, privacy-preserving detection of Coordinated Inauthentic Behavior (CIB) across social media platforms.

---

## What is Dissipate?

Dissipate fills the gap left by the dismantling of the Stanford Internet Observatory (2024), the shutdown of CrowdTangle (August 2024), and the effective collapse of Botometer after Twitter API restrictions (2023). No actively maintained tool combines crowdsourced data collection, ML-based coordination detection, cross-platform correlation, and GDPR-compliant privacy design.

It operates as two products from one platform:

- **Personal View** — A browser extension that scores bots and analyzes feed health entirely on-device. No account required, no data leaves the device.
- **Global View** — An institutional intelligence platform for researchers, journalists, and trust-and-safety teams. Aggregate campaign detection across platforms, served via WebSocket-streamed analyst dashboards and a STIX/TAXII API.

Every consumer user who opts in becomes a sensor in the global intelligence network, creating a data flywheel where the consumer product drives the institutional product's value.

## Three-Tier Privacy Model

Users choose their participation level at install and can change it any time:

| Tier | Name                       | Data leaves device                                              | Account required |
| ---- | -------------------------- | --------------------------------------------------------------- | ---------------- |
| 1    | **Local-Only**             | No                                                              | No               |
| 2    | **Server Sync**            | Yes (pseudonymized)                                             | Yes (free)       |
| 3    | **Anonymous Contribution** | Yes (aggregated signals only, Nebula-style crypto thresholding) | Yes (free)       |

## Tech Stack

| Layer             | Technology                                                              |
| ----------------- | ----------------------------------------------------------------------- |
| Browser extension | TypeScript, wa-sqlite + OPFS, Transformers.js (ONNX), WebExtensions API |
| API & ingestion   | NestJS (TypeScript), PostgreSQL + TimescaleDB, Drizzle ORM              |
| Message bus       | RabbitMQ                                                                |
| Analysis          | Python workers — NetworkX, scikit-learn, Flower (federated learning)    |
| Real-time         | Socket.IO over WebSocket, Redis adapter                                 |
| Vector search     | pgvector (→ Qdrant at scale)                                            |
| Infrastructure    | Kubernetes, Terraform, Prometheus + Grafana                             |

## Status

**Pre-implementation — design complete.**

Architecture decisions, research, component specs, and implementation plans are all written and reviewed. Code scaffolding has not started.

## Repository Structure

```
docs/
├── decisions/          # Architecture Decision Records (ADR-001 – ADR-021)
├── research/           # Literature reviews and technical research (19 papers)
├── diagrams/           # System architecture, data pipeline, analysis engine,
│                       # product flows, operational flows
├── specs/              # Master design spec + 9 component specs
└── plans/              # Implementation plans (10 components)
```

## Key Documents

### Design

- [Master Design Spec](docs/specs/2026-05-17-dissipate-design.md)

### Architecture Decisions

- [ADR-002 — TimescaleDB single-node](docs/decisions/002-timescaledb-single-node.md)
- [ADR-005 — AGPL/MIT dual license](docs/decisions/005-agpl-mit-dual-license.md)
- [ADR-006 — HMAC + DP over k-anonymity](docs/decisions/006-hmac-dp-over-k-anonymity.md)
- [ADR-007 — Nebula over pure LDP](docs/decisions/007-nebula-over-pure-ldp.md)
- [ADR-010 — Local-first three-tier consent](docs/decisions/010-local-first-three-tier-consent.md)
- [ADR-017 — Guardian governance](docs/decisions/017-guardian-governance.md)
- [All ADRs →](docs/decisions/)

### Research

- [001 — Domain landscape & prior work](docs/research/001-domain-landscape.md)
- [002 — Detection methods](docs/research/002-detection-methods.md)
- [003 — Privacy & data engineering](docs/research/003-privacy-data-engineering.md)
- [010 — Local-first architecture](docs/research/010-local-first-architecture.md)
- [All research →](docs/research/)

### Implementation Plans

- [Project setup](docs/plans/2026-05-17-project-setup-plan.md)
- [Data layer](docs/plans/2026-05-17-data-layer-plan.md)
- [Ingestion service](docs/plans/2026-05-17-ingestion-service-plan.md)
- [API & auth](docs/plans/2026-05-17-api-auth-plan.md)
- [WebSocket gateway](docs/plans/2026-05-17-websocket-gateway-plan.md)
- [Analysis pipeline](docs/plans/2026-05-17-analysis-pipeline-plan.md)
- [Campaign detection](docs/plans/2026-05-17-campaign-detection-plan.md)
- [Analyst dashboard](docs/plans/2026-05-17-analyst-dashboard-plan.md)
- [Browser extension](docs/plans/2026-05-17-browser-extension-plan.md)
- [Infrastructure](docs/plans/2026-05-17-infrastructure-plan.md)

## License

Core platform: [AGPL-3.0](LICENSE-AGPL)
Browser extension & SDK: [MIT](LICENSE-MIT)

Dual-licensed to allow open research use while protecting the server-side platform against proprietary forks. See [ADR-005](docs/decisions/005-agpl-mit-dual-license.md).
