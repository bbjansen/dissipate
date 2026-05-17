#!/usr/bin/env bash
# infra/scripts/k8s-smoke-test.sh
# Runs after apply-data-layer.sh to verify all data services are reachable and functional.
# Expects a running Kubernetes cluster with dissipate-data namespace fully deployed.

set -euo pipefail

PASS=0
FAIL=0
NS="dissipate-data"

check() {
  local name="$1"; local result="$2"; local expected="$3"
  if echo "$result" | grep -q "$expected"; then
    echo "PASS: $name"
    ((PASS++))
  else
    echo "FAIL: $name -- got: $result"
    ((FAIL++))
  fi
}

echo "=== Dissipate K8s Data Layer Smoke Test ==="
echo ""

# TimescaleDB: pg_isready
result=$(kubectl exec -n "$NS" statefulset/timescaledb -- pg_isready -U dissipate_worker -d dissipate 2>&1)
check "timescaledb pg_isready" "$result" "accepting connections"

# TimescaleDB: extension check
result=$(kubectl exec -n "$NS" statefulset/timescaledb -- \
  psql -U dissipate_worker -d dissipate -tAc \
  "SELECT string_agg(extname, ',') FROM pg_extension WHERE extname IN ('timescaledb','vector')" 2>&1)
check "timescaledb+pgvector extensions" "$result" "timescaledb"
check "pgvector extension" "$result" "vector"

# TimescaleDB: hypertables
result=$(kubectl exec -n "$NS" statefulset/timescaledb -- \
  psql -U dissipate_worker -d dissipate -tAc \
  "SELECT count(*) FROM timescaledb_information.hypertables" 2>&1)
check "hypertable count (expect 2)" "$result" "2"

# pgBouncer: TCP port open
result=$(kubectl exec -n "$NS" deploy/pgbouncer -- \
  pg_isready -h localhost -p 5432 -U dissipate_worker -d dissipate 2>&1)
check "pgbouncer accepting connections" "$result" "accepting connections"

# redis-ephemeral: no persistence
result=$(kubectl exec -n "$NS" deploy/redis-ephemeral -- redis-cli CONFIG GET appendonly 2>&1)
check "redis-ephemeral appendonly off" "$result" "no"

# redis-auth: AOF enabled
result=$(kubectl exec -n "$NS" deploy/redis-auth -- redis-cli CONFIG GET appendonly 2>&1)
check "redis-auth appendonly on" "$result" "yes"

result=$(kubectl exec -n "$NS" deploy/redis-auth -- redis-cli CONFIG GET appendfsync 2>&1)
check "redis-auth appendfsync everysec" "$result" "everysec"

# RabbitMQ: cluster health
RABBITMQ_POD=$(kubectl get pods -n "$NS" -l app.kubernetes.io/name=dissipate-rabbitmq \
  -o jsonpath='{.items[0].metadata.name}' 2>/dev/null)
if [ -n "$RABBITMQ_POD" ]; then
  result=$(kubectl exec -n "$NS" "$RABBITMQ_POD" -- rabbitmq-diagnostics ping 2>&1)
  check "rabbitmq cluster ping" "$result" "Ping succeeded"
else
  echo "FAIL: rabbitmq -- no pod found"
  ((FAIL++))
fi

# Network policy: ingestion CAN reach pgBouncer
result=$(kubectl run nettest-allow --image=busybox:1.36 --rm -q \
  --restart=Never -n dissipate-ingestion \
  --command -- nc -zw5 pgbouncer.dissipate-data.svc.cluster.local 5432 2>&1 && echo "OPEN" || echo "BLOCKED")
check "ingestion->pgbouncer allowed" "$result" "OPEN"

# Network policy: ingestion CANNOT reach redis-auth
result=$(kubectl run nettest-deny --image=busybox:1.36 --rm -q \
  --restart=Never -n dissipate-ingestion \
  --command -- nc -zw3 redis-auth.dissipate-data.svc.cluster.local 6379 2>&1 && echo "OPEN" || echo "BLOCKED")
check "ingestion->redis-auth blocked" "$result" "BLOCKED"

echo ""
echo "Results: ${PASS} passed, ${FAIL} failed"
[ "$FAIL" -eq 0 ]
