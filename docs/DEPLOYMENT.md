# Deployment prerequisites

> Status: the full stack currently runs from `docker-compose.dev.yml`. The root
> `docker-compose.yml` is a stub (Postgres only). A production compose/topology
> still has to be authored for the target VPS — this doc captures the verified
> prerequisites and gotchas so that work is unambiguous.

## Services (from `docker-compose.dev.yml`)

- **Data**: `postgres` (TimescaleDB + pgvector), `redis-auth`, `redis-ephemeral`, `rabbitmq`.
- **App**: `api` (NestJS), `dashboard` (Next.js), `websocket-gateway`, `analysis-pipeline`.
- **Enrichment / LLM**: `llm-router` (TS), `cognitive-worker` (Python), plus the feature workers (graph, clip, stego, campaign-detection, deep-analysis, temporal, ml-ensemble, radar, shield, push-notification).
- **Observability**: `prometheus`, `grafana`, exporters.

## Hard prerequisites (verified this session)

1. **Local LLM host.** Enrichment falls back to a local Ollama when the remote
   Claude proxy is rate-limited. Ollama must be reachable at `OLLAMA_URL`
   (default `http://host.docker.internal:11434`) with the `OLLAMA_MODEL`
   (default `qwen3:1.7b`) **pulled on that host**. Without it, enrichment 503s
   whenever the proxy is throttled and every observation defaults its 52 fields.
   - Pull it: `ollama pull qwen3:1.7b` (and `qwen3:4b` for higher quality).
2. **Migrations** run via the `db-init` step before the API starts. The
   `platform_type` enum must carry all 11 values and `entities` must have the
   `UNIQUE(entity_type, normalized)` index (else entity persistence fails).
3. **Embeddings** use the local `all-MiniLM-L6-v2` (384-dim) inside the
   cognitive-worker image — the `observations.embedding` column is `vector(384)`.
   Leave `OPENAI_DIRECT_API_KEY` blank/placeholder to use it (OpenAI's 1536-dim
   would not fit without a schema change).
4. **MQ signing**: `MQ_SIGNING_KEY` must match across api / analysis-pipeline /
   cognitive-worker, and `MQ_SIGNING_REQUIRED=true` in prod.

## Configuration

- Copy `.env.example` → `.env` and fill secrets (Postgres, RabbitMQ, Redis,
  `MQ_SIGNING_KEY`, `INTERNAL_WS_KEY`, `API_KEY_LOOKUP_PEPPER`, JWT secrets).
- `ENRICHMENT_PROFILE`: `lite` | `standard` | `full`. `full` (9 calls, all 52
  fields) is richest but ~50% more model load; pick per the deployed LLM.
- `CLAUDE_PROXY_URL`/`CLAUDE_PROXY_API_KEY` for the remote proxy (optional; the
  local Ollama is the reliable fallback).

## Health

Each worker exposes a health port (8080); the API and gateway have health
routes. Wire these to the VPS's process manager / load balancer readiness checks.

## CI note

GitHub Actions is currently billing-blocked on the account, so CI does not run
on PRs. Until that is resolved, verify locally: `pnpm lint`, package typechecks,
the extension + llm-router test suites, and the privacy-invariant checks.
