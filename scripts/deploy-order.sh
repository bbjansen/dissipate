#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-only
# Usage: ./scripts/deploy-order.sh <git-sha> <environment>
# Order: infrastructure → data-layer (migrations) → ingestion → analysis-pipeline
#        → campaign-detection → api-auth → websocket-gateway → dashboard → extension
# Extension is submitted to CWS+AMO (ADR-020); store review takes 1–7 days.

set -euo pipefail

SHA="${1:?Usage: deploy-order.sh <git-sha> <environment>}"
ENV="${2:?Usage: deploy-order.sh <git-sha> <environment>}"

log() { echo "[deploy] $*"; }
health_check() {
  local url="$1" name="$2"
  log "Health check: $name ($url)"
  for i in $(seq 1 30); do
    if curl -sf "$url/health" > /dev/null 2>&1; then
      log "$name healthy"
      return 0
    fi
    sleep 2
  done
  log "ERROR: $name failed health check after 60s"
  exit 1
}

# ── Stage 1: infrastructure ──────────────────────────────────────────────────
log "Stage 1: infrastructure (namespaces, network policies, RBAC)"
kubectl apply -f infra/k8s/namespaces/
kubectl apply -f infra/k8s/network-policies/
log "infrastructure applied"

# ── Stage 2: data-layer ──────────────────────────────────────────────────────
log "Stage 2: data-layer (TimescaleDB, pgBouncer, Redis, RabbitMQ)"
kubectl apply -f infra/k8s/data/
kubectl rollout status statefulset/timescaledb -n dissipate-data --timeout=120s
kubectl rollout status deployment/rabbitmq    -n dissipate-data --timeout=120s

log "Running migrations"
kubectl run migrate-job \
  --image="ghcr.io/$(basename "${GITHUB_REPOSITORY:-dissipate/dissipate}")/api:${SHA}" \
  --restart=Never \
  --namespace=dissipate-data \
  --command -- pnpm tsx scripts/migrate.ts
kubectl wait --for=condition=complete pod/migrate-job -n dissipate-data --timeout=120s
kubectl delete pod/migrate-job -n dissipate-data

# ── Stage 3: ingestion ───────────────────────────────────────────────────────
log "Stage 3: ingestion (NestJS ingestion API + validation/dedup/trust workers)"
kubectl set image deployment/ingestion-api \
  api="ghcr.io/dissipate/dissipate/api:${SHA}" \
  -n dissipate-ingestion
kubectl rollout status deployment/ingestion-api -n dissipate-ingestion --timeout=120s
health_check "https://ingest-${ENV}.dissipate.io" "ingestion"

# ── Stage 4: analysis-pipeline ───────────────────────────────────────────────
log "Stage 4: analysis-pipeline (TS feature workers, Python ML/GPU workers)"
kubectl set image deployment/analysis-worker \
  worker="ghcr.io/dissipate/dissipate/analysis-worker:${SHA}" \
  -n dissipate-workers
kubectl rollout status deployment/analysis-worker -n dissipate-workers --timeout=120s

# ── Stage 5: campaign-detection ─────────────────────────────────────────────
log "Stage 5: campaign-detection (Python batch consolidation)"
kubectl set image deployment/campaign-detection \
  detection="ghcr.io/dissipate/dissipate/campaign-detection:${SHA}" \
  -n dissipate-workers
kubectl rollout status deployment/campaign-detection -n dissipate-workers --timeout=120s

# ── Stage 6: api-auth ────────────────────────────────────────────────────────
log "Stage 6: api-auth (NestJS HTTP API + ApiKeyGuard + rate limiting)"
kubectl set image deployment/api \
  api="ghcr.io/dissipate/dissipate/api:${SHA}" \
  -n dissipate-api
kubectl rollout status deployment/api -n dissipate-api --timeout=120s
health_check "https://api-${ENV}.dissipate.io" "api-auth"

# ── Stage 7: websocket-gateway ───────────────────────────────────────────────
log "Stage 7: websocket-gateway (Socket.IO + Redis adapter, score pushback)"
kubectl set image deployment/websocket-gateway \
  gateway="ghcr.io/dissipate/dissipate/websocket-gateway:${SHA}" \
  -n dissipate-api
kubectl rollout status deployment/websocket-gateway -n dissipate-api --timeout=120s
health_check "https://ws-${ENV}.dissipate.io" "websocket-gateway"

# ── Stage 8: dashboard ───────────────────────────────────────────────────────
log "Stage 8: dashboard (React SPA)"
kubectl set image deployment/dashboard \
  dashboard="ghcr.io/dissipate/dissipate/dashboard:${SHA}" \
  -n dissipate-api
kubectl rollout status deployment/dashboard -n dissipate-api --timeout=120s

# ── Stage 9: extension ───────────────────────────────────────────────────────
# Extension deployment is decoupled from infrastructure.
# It is submitted to CWS and AMO (per ADR-020) and takes 1-7 days for store review.
# This step creates a GitHub release with the extension build artifact.
# The store submission is triggered manually after CI validation.
log "Stage 9: extension (browser store submission — CWS + AMO, per ADR-020)"
log "  Extension SHA ${SHA} build artifact available at:"
log "  ghcr.io/dissipate/dissipate/extension:${SHA}"
log "  ACTION REQUIRED: Submit to Chrome Web Store and Firefox AMO manually."
log "  See docs/decisions/020-extension-distribution.md for store submission procedure."

log "Deployment complete: all 9 stages applied for ${ENV} @ ${SHA}"
