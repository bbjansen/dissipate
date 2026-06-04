# ADR-038: pnpm Monorepo Structure

**Date**: 2026-05-19
**Status**: Accepted
**Deciders**: Dissipate Core Team
**Category**: Technical

## Context

Dissipate spans multiple runtimes and deployment targets: a NestJS API server, a Next.js dashboard, a Chrome extension, six Python ML/GPU workers, shared TypeScript libraries, and infrastructure configuration. These components share domain types, queue/exchange name constants, and cryptographic utilities. The build, test, and deployment workflow must support this heterogeneous stack without imposing a single-runtime toolchain.

Three monorepo approaches were evaluated:

**Nx**: A full-featured monorepo build system with dependency graph analysis, affected-based test execution, and remote caching. Nx imposes its own project configuration format (`project.json`), build executors, and CLI. Its value scales with team size and CI complexity. For a project with a small team and mixed TypeScript/Python runtimes, Nx's configuration overhead and TypeScript-centric executor model are a poor fit for Python workers that use `pyproject.toml` and `uv`.

**Turborepo**: A lightweight build orchestrator focused on task caching and pipeline definition. Turborepo is simpler than Nx but is TypeScript/JavaScript-only — it has no native support for Python projects. Python workers would exist outside Turborepo's dependency graph, requiring separate CI pipeline configuration.

**pnpm workspaces**: pnpm's workspace protocol provides dependency resolution across packages in a monorepo without imposing a build system. Each package maintains its own `package.json` with standard scripts. pnpm's content-addressable store deduplicates dependencies across the monorepo. Python workers are included in the workspace root directory structure but manage their own dependencies via `pyproject.toml` and `uv`, independent of pnpm.

## Decision

Use pnpm workspaces as the monorepo package manager. The workspace topology is defined in `pnpm-workspace.yaml`:

```yaml
packages:
  - 'apps/*'
  - 'libs/*'
  - 'services/*'
  - 'extension'
```

### Workspace Topology

| Directory                       | Runtime                 | Contents                                            |
| ------------------------------- | ----------------------- | --------------------------------------------------- |
| `apps/api`                      | TypeScript (NestJS)     | API server, ingestion, modules                      |
| `apps/dashboard`                | TypeScript (Next.js)    | Dashboard web application                           |
| `apps/analysis-pipeline`        | TypeScript (NestJS)     | Pipeline workers, topology                          |
| `apps/websocket-gateway`        | TypeScript (NestJS)     | WebSocket push gateway                              |
| `libs/queues`                   | TypeScript              | Exchange/queue name constants (`@dissipate/queues`) |
| `libs/domain`                   | TypeScript              | Shared domain types (`@dissipate/domain`)           |
| `libs/crypto`                   | TypeScript              | HMAC, DP noise utilities (`@dissipate/crypto`)      |
| `libs/common`                   | TypeScript              | Guards, pagination, base repository                 |
| `services/data-collector`       | TypeScript (Playwright) | Server-side data collection                         |
| `services/llm-router`           | TypeScript              | LLM provider routing and failover                   |
| `services/campaign-detection`   | Python                  | Campaign clustering and detection                   |
| `services/cognitive-enrichment` | Python                  | LLM-based cognitive analysis                        |
| `services/clip-embeddings`      | Python                  | CLIP + steganalysis GPU worker                      |
| `services/push-notification`    | Python                  | Web Push delivery                                   |
| `services/radar`                | Python                  | Radar alerting worker                               |
| `services/shield`               | Python                  | Shield alerting worker                              |
| `extension`                     | TypeScript (Vite)       | Chrome/Firefox browser extension                    |
| `infrastructure/`               | HCL/YAML                | Terraform, Kubernetes manifests, monitoring         |

### TypeScript + Python Coexistence

TypeScript packages use pnpm for dependency management and reference each other via the `workspace:*` protocol. Python packages use `pyproject.toml` with `uv` for dependency management and are independent of the pnpm dependency graph.

Cross-runtime contracts (queue names, exchange names, domain types) are defined in TypeScript (`@dissipate/queues`, `@dissipate/domain`) as the source of truth. Python workers duplicate these constants as Python string literals. Synchronization is manual and verified in CI via a lint step that checks Python constants match their TypeScript counterparts.

### Shared Libraries

- **`@dissipate/queues`**: Exchange and queue name constants, exported as frozen objects with TypeScript literal types. Used by all TypeScript services to ensure compile-time correctness of queue/exchange references.
- **`@dissipate/domain`**: Shared domain types (observation, campaign, trust score DTOs). Used by the API, dashboard, and extension.
- **`@dissipate/crypto`**: HMAC and differential privacy utilities shared between the API and extension.

## Consequences

### Positive

- pnpm workspaces impose minimal configuration overhead. Each package maintains standard `package.json` scripts; no build executor configuration or custom CLI is required.
- The content-addressable store deduplicates dependencies across all TypeScript packages, reducing `node_modules` disk usage by approximately 60% compared to npm.
- Python workers are included in the repository directory structure without being forced into a JavaScript build system. Each Python service manages its own dependencies independently.
- The `workspace:*` protocol ensures that TypeScript library changes are immediately reflected in all consuming packages without manual version bumping.

### Negative

- pnpm workspaces provide no build orchestration, dependency graph analysis, or remote caching. Build ordering, parallel task execution, and cache invalidation are handled by CI scripts rather than a build system. This is manageable at current scale but may require Turborepo or Nx if CI times become a bottleneck.
- Cross-runtime constant synchronization (TypeScript to Python) is manual. A mismatch in queue names between TypeScript and Python would cause a runtime failure, not a build error.
- pnpm's strict dependency hoisting rules occasionally require explicit peer dependency declarations that npm would resolve implicitly. This surfaces as build errors when adding new dependencies.

### Neutral

- The `infrastructure/` directory is not a pnpm workspace package. It contains Terraform HCL, Kubernetes YAML, and Grafana dashboard JSON — none of which have `package.json` files. These are managed by their respective toolchains (Terraform CLI, kubectl, Grafana provisioning).
- Adding Turborepo on top of pnpm workspaces is a non-breaking change. Turborepo reads `pnpm-workspace.yaml` directly and can be adopted incrementally to add build caching without restructuring the workspace.
