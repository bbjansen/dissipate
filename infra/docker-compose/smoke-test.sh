#!/usr/bin/env bash
# infra/docker-compose/smoke-test.sh
# Run after: docker-compose up -d
# Expected: all checks pass (exit 0)

set -euo pipefail

PASS=0
FAIL=0

check() {
  local name="$1"; local cmd="$2"; local expected="$3"
  local result
  result=$(eval "$cmd" 2>/dev/null || echo "ERROR")
  if echo "$result" | grep -q "$expected"; then
    echo "PASS: $name"
    ((PASS++))
  else
    echo "FAIL: $name -- got: $result"
    ((FAIL++))
  fi
}

# TimescaleDB: extension active
check "timescaledb extension" \
  "docker exec dissipate-postgres psql -U dissipate_dev -d dissipate -tAc \"SELECT extname FROM pg_extension WHERE extname='timescaledb'\"" \
  "timescaledb"

# pgvector extension
check "pgvector extension" \
  "docker exec dissipate-postgres psql -U dissipate_dev -d dissipate -tAc \"SELECT extname FROM pg_extension WHERE extname='vector'\"" \
  "vector"

# Hypertables exist
check "observations hypertable" \
  "docker exec dissipate-postgres psql -U dissipate_dev -d dissipate -tAc \"SELECT hypertable_name FROM timescaledb_information.hypertables WHERE hypertable_name='observations'\"" \
  "observations"

check "events hypertable" \
  "docker exec dissipate-postgres psql -U dissipate_dev -d dissipate -tAc \"SELECT hypertable_name FROM timescaledb_information.hypertables WHERE hypertable_name='events'\"" \
  "events"

# pgBouncer reachable on port 5433
check "pgbouncer connectivity" \
  "docker exec dissipate-pgbouncer psql -h localhost -p 5432 -U dissipate_dev -d dissipate -tAc 'SELECT 1'" \
  "1"

# RabbitMQ management API
check "rabbitmq management" \
  "curl -sf -u dissipate_dev:dev_password_change_me http://localhost:15672/api/overview" \
  "rabbitmq_version"

# q.validate queue exists
check "q.validate queue" \
  "curl -sf -u dissipate_dev:dev_password_change_me 'http://localhost:15672/api/queues/%2Fdissipate/q.validate'" \
  "q.validate"

# q.feature.cognitive queue exists (NOT q.feature.llm -- that queue was removed)
check "q.feature.cognitive queue" \
  "curl -sf -u dissipate_dev:dev_password_change_me 'http://localhost:15672/api/queues/%2Fdissipate/q.feature.cognitive'" \
  "q.feature.cognitive"

# redis-ephemeral: no persistence
check "redis-ephemeral ping" \
  "docker exec dissipate-redis-ephemeral redis-cli ping" \
  "PONG"

check "redis-ephemeral no aof" \
  "docker exec dissipate-redis-ephemeral redis-cli config get appendonly" \
  "no"

# redis-auth: AOF enabled
check "redis-auth ping" \
  "docker exec dissipate-redis-auth redis-cli -p 6380 ping" \
  "PONG"

check "redis-auth aof enabled" \
  "docker exec dissipate-redis-auth redis-cli -p 6380 config get appendonly" \
  "yes"

echo ""
echo "Results: ${PASS} passed, ${FAIL} failed"
[ "$FAIL" -eq 0 ]
