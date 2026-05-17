# Infrastructure Plan A — Local Dev + Core Data Infrastructure

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stand up the full local development environment (Docker Compose) and core Kubernetes data infrastructure (namespaces, secrets, TimescaleDB, pgBouncer, Redis split, RabbitMQ) so every other Dissipate component has a working data layer to connect to.

**Architecture:** Docker Compose mirrors the production Kubernetes topology for local development — same services, same ports, same credentials structure. Kubernetes manifests in `infra/k8s/` define the six namespaces with default-deny network policies, then each stateful component in `dissipate-data` as a StatefulSet (TimescaleDB) or Deployment (pgBouncer, Redis×2, RabbitMQ via Cluster Operator). Terraform (Plan B) wires these together for cloud provisioning; this plan only covers K8s manifests applied directly via `kubectl`/`kustomize`.

**Tech Stack:** Docker Compose 2.x, Kubernetes 1.29+, Helm 3, RabbitMQ Cluster Operator 2.x, TimescaleDB 2.21 (PostgreSQL 16), pgBouncer 1.22+, Redis 7.x

---

## File Structure

All files created by this plan:

```
infra/
├── docker-compose/
│   ├── docker-compose.yml            # All local dev services
│   ├── .env.example                  # Template for local overrides
│   └── init/
│       ├── postgres/
│       │   └── 01-init.sql           # TimescaleDB extension + hypertables + pgvector
│       └── rabbitmq/
│           └── definitions.json      # Exchange + queue topology
├── k8s/
│   ├── namespaces/
│   │   ├── dissipate-ingestion.yaml  # Namespace + default-deny NetworkPolicy
│   │   ├── dissipate-workers.yaml
│   │   ├── dissipate-api.yaml
│   │   ├── dissipate-data.yaml
│   │   ├── dissipate-ml.yaml
│   │   └── dissipate-observability.yaml
│   ├── secrets/
│   │   ├── postgres-credentials.yaml    # K8s Secret (placeholder — no real creds)
│   │   ├── redis-ephemeral-credentials.yaml
│   │   └── redis-auth-credentials.yaml
│   ├── data/
│   │   ├── timescaledb-statefulset.yaml  # TimescaleDB StatefulSet + Service
│   │   ├── pgbouncer-deployment.yaml     # pgBouncer Deployment + Service (Bitnami env-var config)
│   │   ├── redis-ephemeral-deployment.yaml  # Redis no-persistence Deployment + Service
│   │   ├── redis-auth-deployment.yaml       # Redis AOF Deployment + Service + PVC
│   │   └── rabbitmq-cluster.yaml         # RabbitmqCluster CR (operator-managed)
│   └── network-policies/
│       ├── data-ingress.yaml          # Allow ingestion/workers/api/ml → data layer
│       └── data-egress.yaml           # Deny all egress from dissipate-data
└── scripts/
    ├── install-rabbitmq-operator.sh   # Install RabbitMQ Cluster Operator
    ├── apply-namespaces.sh            # kubectl apply all namespace manifests
    └── apply-data-layer.sh            # kubectl apply all data-layer manifests in order
```

---

## Task 1: Docker Compose — Environment File

**Files:**

- Create: `infra/docker-compose/.env.example`
- **Step 1: Write the env template**

```bash
# infra/docker-compose/.env.example
# Copy to .env and fill in values before running docker-compose up

# PostgreSQL / TimescaleDB
POSTGRES_USER=dissipate_dev
POSTGRES_PASSWORD=dev_password_change_me
POSTGRES_DB=dissipate

# pgBouncer
PGBOUNCER_POOL_MODE=transaction
PGBOUNCER_MAX_CLIENT_CONN=1000
PGBOUNCER_DEFAULT_POOL_SIZE=20

# RabbitMQ
RABBITMQ_DEFAULT_USER=dissipate_dev
RABBITMQ_DEFAULT_PASS=dev_password_change_me
RABBITMQ_DEFAULT_VHOST=dissipate

# Redis (both instances share no password in dev; set AUTH_TOKEN in staging+)
REDIS_EPHEMERAL_PORT=6379
REDIS_AUTH_PORT=6380
```

- **Step 2: Copy to `.env` and confirm file exists**

```bash
cp infra/docker-compose/.env.example infra/docker-compose/.env
ls -la infra/docker-compose/.env
```

Expected: file exists, not tracked by git (add `infra/docker-compose/.env` to `.gitignore`).

- **Step 3: Add `.env` to `.gitignore`**

```bash
echo "infra/docker-compose/.env" >> .gitignore
git add .gitignore
```

- **Step 4: Commit**

```bash
git add infra/docker-compose/.env.example .gitignore
git commit -m "chore(infra): add docker-compose env template and gitignore"
```

---

## Task 2: Database Initialization SQL

**Files:**

- Create: `infra/docker-compose/init/postgres/01-init.sql`

This script runs once when the TimescaleDB container starts with an empty data directory. It installs extensions, creates the two hypertables, and sets compression policies matching ADR-002.

- **Step 1: Write the failing validation (test the SQL exists and is loadable)**

Create `infra/docker-compose/init/postgres/01-init.sql` then validate it can be parsed by `psql --set ON_ERROR_STOP=1 -f`:

```bash
# This will be run after docker-compose up in Task 3. Record the expected output here.
# Expected after container start: psql connects, \dt shows hypertable chunks
```

- **Step 2: Write the SQL**

```sql
-- infra/docker-compose/init/postgres/01-init.sql

-- Extensions: must be created before any tables that use them
CREATE EXTENSION IF NOT EXISTS timescaledb;
CREATE EXTENSION IF NOT EXISTS vector;

-- ============================================================
-- Observations hypertable
-- Primary ingestion table for pseudonymized feed observations
-- Chunk interval: 7 days (per ADR-002)
-- compress_after: 14 days (≥ 2× chunk interval, per ADR-002 critical rule)
-- ============================================================
CREATE TABLE IF NOT EXISTS observations (
    id              BIGSERIAL,
    occurred_at     TIMESTAMPTZ        NOT NULL,
    platform        TEXT               NOT NULL,
    collector_id    TEXT               NOT NULL,  -- HMAC-pseudonymized
    content_hash    TEXT               NOT NULL,  -- HMAC of raw content
    trust_score     DOUBLE PRECISION,
    dp_epsilon      DOUBLE PRECISION,             -- NOT NULL enforced at Growth stage
    embedding       VECTOR(1536),                 -- DP-noised text embedding
    raw_features    JSONB,
    PRIMARY KEY (id, occurred_at)
);

SELECT create_hypertable(
    'observations',
    'occurred_at',
    chunk_time_interval => INTERVAL '7 days',
    if_not_exists => TRUE
);

-- Stage 2 (Growth) only — uncomment when enabling compression:
-- SELECT add_compression_policy('observations', INTERVAL '14 days');

-- ============================================================
-- Events hypertable (append-only audit log)
-- Chunk interval: 1 day (per ADR-002)
-- compress_after: 2 days (≥ 2× chunk interval, per ADR-002 critical rule)
-- ============================================================
CREATE TABLE IF NOT EXISTS events (
    id              BIGSERIAL,
    occurred_at     TIMESTAMPTZ   NOT NULL,
    event_type      TEXT          NOT NULL,
    payload         JSONB,
    trace_id        TEXT,
    PRIMARY KEY (id, occurred_at)
);

SELECT create_hypertable(
    'events',
    'occurred_at',
    chunk_time_interval => INTERVAL '1 day',
    if_not_exists => TRUE
);

-- Stage 2 (Growth) only — uncomment when enabling compression:
-- SELECT add_compression_policy('events', INTERVAL '2 days');

-- ============================================================
-- Author embeddings (pgvector ANN store — ADR-003)
-- Separate from hypertables; migrates to Qdrant at 10M rows
-- ============================================================
CREATE TABLE IF NOT EXISTS author_embeddings (
    id              BIGSERIAL     PRIMARY KEY,
    author_id       TEXT          NOT NULL UNIQUE,  -- HMAC-pseudonymized
    platform        TEXT          NOT NULL,
    embedding       VECTOR(1536)  NOT NULL,
    dp_epsilon      DOUBLE PRECISION NOT NULL,
    updated_at      TIMESTAMPTZ   NOT NULL DEFAULT now()
);

-- HNSW index for ANN search (cosine distance)
CREATE INDEX IF NOT EXISTS author_embeddings_hnsw
    ON author_embeddings USING hnsw (embedding vector_cosine_ops);

-- ============================================================
-- Database roles for each service (connection pool users)
-- ============================================================
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'dissipate_ingest') THEN
        CREATE ROLE dissipate_ingest LOGIN PASSWORD 'dev_ingest_password';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'dissipate_worker') THEN
        CREATE ROLE dissipate_worker LOGIN PASSWORD 'dev_worker_password';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'dissipate_api') THEN
        CREATE ROLE dissipate_api LOGIN PASSWORD 'dev_api_password';
    END IF;
END
$$;

GRANT INSERT, SELECT ON observations TO dissipate_ingest;
GRANT INSERT, SELECT ON events TO dissipate_ingest;
GRANT SELECT, INSERT, UPDATE ON observations TO dissipate_worker;
GRANT SELECT, INSERT, UPDATE ON author_embeddings TO dissipate_worker;
GRANT SELECT ON observations, events, author_embeddings TO dissipate_api;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO dissipate_ingest, dissipate_worker, dissipate_api;
```

- **Step 3: Commit**

```bash
git add infra/docker-compose/init/postgres/01-init.sql
git commit -m "chore(infra): add TimescaleDB initialization SQL with hypertables and pgvector"
```

---

## Task 3: RabbitMQ Exchange and Queue Definitions

**Files:**

- Create: `infra/docker-compose/init/rabbitmq/definitions.json`

This file is loaded by RabbitMQ on first start via `RABBITMQ_SERVER_ADDITIONAL_ERL_ARGS` or the management plugin `load_definitions`. It creates the full queue topology from the spec without any manual RabbitMQ admin UI steps.

- **Step 1: Write the failing validation**

After `docker-compose up`, run:

```bash
curl -s -u dissipate_dev:dev_password_change_me \
  http://localhost:15672/api/queues/%2Fdissipate \
  | python3 -m json.tool | grep '"name"'
```

Expected output: 12+ queue names including `q.validate`, `q.dedup`, `q.trust_score`, `q.feature.graph`, `q.feature.cognitive`, `q.consolidate`, `q.alert.push`, and their DLQ counterparts.

- **Step 2: Write the definitions JSON**

```json
{
  "vhosts": [
    { "name": "dissipate" }
  ],
  "exchanges": [
    {
      "name": "ingest.raw",
      "vhost": "dissipate",
      "type": "topic",
      "durable": true,
      "auto_delete": false,
      "arguments": {}
    },
    {
      "name": "analysis.fanout",
      "vhost": "dissipate",
      "type": "fanout",
      "durable": true,
      "auto_delete": false,
      "arguments": {}
    },
    {
      "name": "dlx",
      "vhost": "dissipate",
      "type": "direct",
      "durable": true,
      "auto_delete": false,
      "arguments": {}
    }
  ],
  "queues": [
    {
      "name": "q.validate",
      "vhost": "dissipate",
      "durable": true,
      "auto_delete": false,
      "arguments": {
        "x-dead-letter-exchange": "dlx",
        "x-dead-letter-routing-key": "q.validate.dlq",
        "x-message-ttl": 3600000
      }
    },
    {
      "name": "q.validate.dlq",
      "vhost": "dissipate",
      "durable": true,
      "auto_delete": false,
      "arguments": {}
    },
    {
      "name": "q.dedup",
      "vhost": "dissipate",
      "durable": true,
      "auto_delete": false,
      "arguments": {
        "x-dead-letter-exchange": "dlx",
        "x-dead-letter-routing-key": "q.dedup.dlq",
        "x-message-ttl": 3600000
      }
    },
    {
      "name": "q.dedup.dlq",
      "vhost": "dissipate",
      "durable": true,
      "auto_delete": false,
      "arguments": {}
    },
    {
      "name": "q.trust_score",
      "vhost": "dissipate",
      "durable": true,
      "auto_delete": false,
      "arguments": {
        "x-dead-letter-exchange": "dlx",
        "x-dead-letter-routing-key": "q.trust_score.dlq",
        "x-message-ttl": 3600000
      }
    },
    {
      "name": "q.trust_score.dlq",
      "vhost": "dissipate",
      "durable": true,
      "auto_delete": false,
      "arguments": {}
    },
    {
      "name": "q.feature.graph",
      "vhost": "dissipate",
      "durable": true,
      "auto_delete": false,
      "arguments": {
        "x-dead-letter-exchange": "dlx",
        "x-dead-letter-routing-key": "q.feature.graph.dlq",
        "x-message-ttl": 7200000
      }
    },
    {
      "name": "q.feature.graph.dlq",
      "vhost": "dissipate",
      "durable": true,
      "auto_delete": false,
      "arguments": {}
    },
    {
      "name": "q.feature.cognitive",
      "vhost": "dissipate",
      "durable": true,
      "auto_delete": false,
      "arguments": {
        "x-dead-letter-exchange": "dlx",
        "x-dead-letter-routing-key": "q.feature.cognitive.dlq",
        "x-message-ttl": 7200000
      }
    },
    {
      "name": "q.feature.cognitive.dlq",
      "vhost": "dissipate",
      "durable": true,
      "auto_delete": false,
      "arguments": {}
    },
    {
      "name": "q.feature.clip",
      "vhost": "dissipate",
      "durable": true,
      "auto_delete": false,
      "arguments": {
        "x-dead-letter-exchange": "dlx",
        "x-dead-letter-routing-key": "q.feature.clip.dlq",
        "x-message-ttl": 7200000
      }
    },
    {
      "name": "q.feature.clip.dlq",
      "vhost": "dissipate",
      "durable": true,
      "auto_delete": false,
      "arguments": {}
    },
    {
      "name": "q.feature.stego",
      "vhost": "dissipate",
      "durable": true,
      "auto_delete": false,
      "arguments": {
        "x-dead-letter-exchange": "dlx",
        "x-dead-letter-routing-key": "q.feature.stego.dlq",
        "x-message-ttl": 7200000
      }
    },
    {
      "name": "q.feature.stego.dlq",
      "vhost": "dissipate",
      "durable": true,
      "auto_delete": false,
      "arguments": {}
    },
    {
      "name": "q.feature.ml_score",
      "vhost": "dissipate",
      "durable": true,
      "auto_delete": false,
      "arguments": {
        "x-dead-letter-exchange": "dlx",
        "x-dead-letter-routing-key": "q.feature.ml_score.dlq",
        "x-message-ttl": 7200000
      }
    },
    {
      "name": "q.feature.ml_score.dlq",
      "vhost": "dissipate",
      "durable": true,
      "auto_delete": false,
      "arguments": {}
    },
    {
      "name": "q.consolidate",
      "vhost": "dissipate",
      "durable": true,
      "auto_delete": false,
      "arguments": {
        "x-dead-letter-exchange": "dlx",
        "x-dead-letter-routing-key": "q.consolidate.dlq",
        "x-message-ttl": 14400000
      }
    },
    {
      "name": "q.consolidate.dlq",
      "vhost": "dissipate",
      "durable": true,
      "auto_delete": false,
      "arguments": {}
    },
    {
      "name": "q.alert.push",
      "vhost": "dissipate",
      "durable": true,
      "auto_delete": false,
      "arguments": {
        "x-dead-letter-exchange": "dlx",
        "x-dead-letter-routing-key": "q.alert.push.dlq",
        "x-message-ttl": 300000
      }
    },
    {
      "name": "q.alert.push.dlq",
      "vhost": "dissipate",
      "durable": true,
      "auto_delete": false,
      "arguments": {}
    }
  ],
  "bindings": [
    {
      "source": "ingest.raw",
      "vhost": "dissipate",
      "destination": "q.validate",
      "destination_type": "queue",
      "routing_key": "observation.raw",
      "arguments": {}
    },
    {
      "source": "dlx",
      "vhost": "dissipate",
      "destination": "q.validate.dlq",
      "destination_type": "queue",
      "routing_key": "q.validate.dlq",
      "arguments": {}
    },
    {
      "source": "dlx",
      "vhost": "dissipate",
      "destination": "q.dedup.dlq",
      "destination_type": "queue",
      "routing_key": "q.dedup.dlq",
      "arguments": {}
    },
    {
      "source": "dlx",
      "vhost": "dissipate",
      "destination": "q.trust_score.dlq",
      "destination_type": "queue",
      "routing_key": "q.trust_score.dlq",
      "arguments": {}
    },
    {
      "source": "dlx",
      "vhost": "dissipate",
      "destination": "q.feature.graph.dlq",
      "destination_type": "queue",
      "routing_key": "q.feature.graph.dlq",
      "arguments": {}
    },
    {
      "source": "dlx",
      "vhost": "dissipate",
      "destination": "q.feature.cognitive.dlq",
      "destination_type": "queue",
      "routing_key": "q.feature.cognitive.dlq",
      "arguments": {}
    },
    {
      "source": "dlx",
      "vhost": "dissipate",
      "destination": "q.feature.clip.dlq",
      "destination_type": "queue",
      "routing_key": "q.feature.clip.dlq",
      "arguments": {}
    },
    {
      "source": "dlx",
      "vhost": "dissipate",
      "destination": "q.feature.stego.dlq",
      "destination_type": "queue",
      "routing_key": "q.feature.stego.dlq",
      "arguments": {}
    },
    {
      "source": "dlx",
      "vhost": "dissipate",
      "destination": "q.feature.ml_score.dlq",
      "destination_type": "queue",
      "routing_key": "q.feature.ml_score.dlq",
      "arguments": {}
    },
    {
      "source": "dlx",
      "vhost": "dissipate",
      "destination": "q.consolidate.dlq",
      "destination_type": "queue",
      "routing_key": "q.consolidate.dlq",
      "arguments": {}
    },
    {
      "source": "dlx",
      "vhost": "dissipate",
      "destination": "q.alert.push.dlq",
      "destination_type": "queue",
      "routing_key": "q.alert.push.dlq",
      "arguments": {}
    },
    {
      "source": "analysis.fanout",
      "vhost": "dissipate",
      "destination": "q.dedup",
      "destination_type": "queue",
      "routing_key": "",
      "arguments": {}
    },
    {
      "source": "analysis.fanout",
      "vhost": "dissipate",
      "destination": "q.trust_score",
      "destination_type": "queue",
      "routing_key": "",
      "arguments": {}
    }
  ],
  "permissions": [
    {
      "user": "dissipate_dev",
      "vhost": "dissipate",
      "configure": ".*",
      "write": ".*",
      "read": ".*"
    }
  ]
}
```

- **Step 3: Commit**

```bash
git add infra/docker-compose/init/rabbitmq/definitions.json
git commit -m "chore(infra): add RabbitMQ exchange and queue definitions for local dev"
```

---

## Task 4: Docker Compose — All Services

**Files:**

- Create: `infra/docker-compose/docker-compose.yml`
- **Step 1: Write the failing smoke test (to run after `docker-compose up`)**

Save this as `infra/docker-compose/smoke-test.sh`:

```bash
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
    echo "FAIL: $name — got: $result"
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

# q.feature.cognitive queue exists (NOT q.feature.llm — that queue was removed)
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
```

```bash
chmod +x infra/docker-compose/smoke-test.sh
```

- **Step 2: Run smoke test (should fail — services not up yet)**

```bash
cd infra/docker-compose && bash smoke-test.sh 2>&1 | head -5
```

Expected: `FAIL: timescaledb extension` (services not running).

- **Step 3: Write docker-compose.yml**

```yaml
# infra/docker-compose/docker-compose.yml
version: "3.9"

x-logging: &default-logging
  driver: json-file
  options:
    max-size: "10m"
    max-file: "3"

services:
  # ============================================================
  # TimescaleDB (PostgreSQL 16 + TimescaleDB 2.21 + pgvector)
  # ============================================================
  postgres:
    image: timescale/timescaledb-ha:pg16-latest
    container_name: dissipate-postgres
    environment:
      POSTGRES_USER: ${POSTGRES_USER}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
      POSTGRES_DB: ${POSTGRES_DB}
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data
      - ./init/postgres:/docker-entrypoint-initdb.d:ro
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${POSTGRES_USER} -d ${POSTGRES_DB}"]
      interval: 10s
      timeout: 5s
      retries: 5
      start_period: 30s
    logging: *default-logging
    networks:
      - dissipate-dev

  # ============================================================
  # pgBouncer (transaction pool mode — sits between apps and Postgres)
  # Port: 5433 (apps connect here, not directly to Postgres)
  # ============================================================
  pgbouncer:
    image: bitnami/pgbouncer:1.22.1
    container_name: dissipate-pgbouncer
    environment:
      POSTGRESQL_HOST: postgres
      POSTGRESQL_PORT: 5432
      POSTGRESQL_DATABASE: ${POSTGRES_DB}
      PGBOUNCER_DATABASE: ${POSTGRES_DB}
      PGBOUNCER_POOL_MODE: ${PGBOUNCER_POOL_MODE}
      PGBOUNCER_MAX_CLIENT_CONN: ${PGBOUNCER_MAX_CLIENT_CONN}
      PGBOUNCER_DEFAULT_POOL_SIZE: ${PGBOUNCER_DEFAULT_POOL_SIZE}
      PGBOUNCER_AUTH_TYPE: md5
      PGBOUNCER_AUTH_USER: ${POSTGRES_USER}
      POSTGRESQL_USERNAME: ${POSTGRES_USER}
      POSTGRESQL_PASSWORD: ${POSTGRES_PASSWORD}
    ports:
      - "5433:5432"
    depends_on:
      postgres:
        condition: service_healthy
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -h localhost -p 5432 -U ${POSTGRES_USER}"]
      interval: 10s
      timeout: 5s
      retries: 5
    logging: *default-logging
    networks:
      - dissipate-dev

  # ============================================================
  # redis-ephemeral: NO persistence (Socket.IO adapter, rate limits, score cache)
  # Port: 6379
  # ============================================================
  redis-ephemeral:
    image: redis:7.2-alpine
    container_name: dissipate-redis-ephemeral
    command: >
      redis-server
      --appendonly no
      --save ""
      --maxmemory 512mb
      --maxmemory-policy allkeys-lru
    ports:
      - "6379:6379"
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 10s
      timeout: 3s
      retries: 5
    logging: *default-logging
    networks:
      - dissipate-dev

  # ============================================================
  # redis-auth: AOF persistence (session tokens, API key revocation)
  # Port: 6380
  # appendfsync everysec: < 1 second data loss tolerance (spec §11.3)
  # ============================================================
  redis-auth:
    image: redis:7.2-alpine
    container_name: dissipate-redis-auth
    command: >
      redis-server
      --appendonly yes
      --appendfsync everysec
      --maxmemory 256mb
      --maxmemory-policy noeviction
    ports:
      - "6380:6379"
    volumes:
      - redis_auth_data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 10s
      timeout: 3s
      retries: 5
    logging: *default-logging
    networks:
      - dissipate-dev

  # ============================================================
  # RabbitMQ (4.x with management plugin)
  # AMQP: 5672 | Management UI: 15672
  # Loads queue/exchange topology from definitions.json on first start
  # ============================================================
  rabbitmq:
    image: rabbitmq:4-management-alpine
    container_name: dissipate-rabbitmq
    environment:
      RABBITMQ_DEFAULT_USER: ${RABBITMQ_DEFAULT_USER}
      RABBITMQ_DEFAULT_PASS: ${RABBITMQ_DEFAULT_PASS}
      RABBITMQ_DEFAULT_VHOST: ${RABBITMQ_DEFAULT_VHOST}
      # RABBITMQ_DEFINITIONS_FILE is the correct approach for RabbitMQ 4.x.
      # RABBITMQ_SERVER_ADDITIONAL_ERL_ARGS with load_definitions is fragile in 4.x and removed here.
      RABBITMQ_DEFINITIONS_FILE: /etc/rabbitmq/definitions.json
    ports:
      - "5672:5672"
      - "15672:15672"
    volumes:
      - rabbitmq_data:/var/lib/rabbitmq
      - ./init/rabbitmq/definitions.json:/etc/rabbitmq/definitions.json:ro
    healthcheck:
      test: ["CMD", "rabbitmq-diagnostics", "ping"]
      interval: 15s
      timeout: 10s
      retries: 5
      start_period: 30s
    logging: *default-logging
    networks:
      - dissipate-dev

volumes:
  postgres_data:
  redis_auth_data:
  rabbitmq_data:

networks:
  dissipate-dev:
    driver: bridge
```

- **Step 4: Start services and run smoke test**

```bash
cd infra/docker-compose
docker compose --env-file .env up -d
# Wait ~60s for TimescaleDB initialization on first start
sleep 60
bash smoke-test.sh
```

Expected output:

```
PASS: timescaledb extension
PASS: pgvector extension
PASS: observations hypertable
PASS: events hypertable
PASS: pgbouncer connectivity
PASS: rabbitmq management
PASS: q.validate queue
PASS: q.feature.cognitive queue
PASS: redis-ephemeral ping
PASS: redis-ephemeral no aof
PASS: redis-auth ping
PASS: redis-auth aof enabled

Results: 12 passed, 0 failed
```

- **Step 5: Commit**

```bash
git add infra/docker-compose/docker-compose.yml infra/docker-compose/smoke-test.sh
git commit -m "chore(infra): add docker-compose local dev stack with smoke test"
```

---

## Task 5: Kubernetes Namespace Manifests

**Files:**

- Create: `infra/k8s/namespaces/dissipate-ingestion.yaml`
- Create: `infra/k8s/namespaces/dissipate-workers.yaml`
- Create: `infra/k8s/namespaces/dissipate-api.yaml`
- Create: `infra/k8s/namespaces/dissipate-data.yaml`
- Create: `infra/k8s/namespaces/dissipate-ml.yaml`
- Create: `infra/k8s/namespaces/dissipate-observability.yaml`
- Create: `infra/scripts/apply-namespaces.sh`

The default-deny NetworkPolicy is applied in the same manifest as the namespace. Each file is self-contained.

- **Step 1: Write the failing validation**

```bash
kubectl get namespaces | grep dissipate
```

Expected before applying: no output (namespaces don't exist yet).

- **Step 2: Write the namespace manifests**

`infra/k8s/namespaces/dissipate-ingestion.yaml`:

```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: dissipate-ingestion
  labels:
    app.kubernetes.io/managed-by: kubectl
    dissipate.io/namespace-type: ingestion
---
# Default deny-all: all allowed traffic is explicitly permitted in data-ingress.yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: default-deny-all
  namespace: dissipate-ingestion
spec:
  podSelector: {}
  policyTypes:
    - Ingress
    - Egress
```

`infra/k8s/namespaces/dissipate-workers.yaml`:

```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: dissipate-workers
  labels:
    app.kubernetes.io/managed-by: kubectl
    dissipate.io/namespace-type: workers
---
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: default-deny-all
  namespace: dissipate-workers
spec:
  podSelector: {}
  policyTypes:
    - Ingress
    - Egress
```

`infra/k8s/namespaces/dissipate-api.yaml`:

```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: dissipate-api
  labels:
    app.kubernetes.io/managed-by: kubectl
    dissipate.io/namespace-type: api
---
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: default-deny-all
  namespace: dissipate-api
spec:
  podSelector: {}
  policyTypes:
    - Ingress
    - Egress
```

`infra/k8s/namespaces/dissipate-data.yaml`:

```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: dissipate-data
  labels:
    app.kubernetes.io/managed-by: kubectl
    dissipate.io/namespace-type: data
---
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: default-deny-all
  namespace: dissipate-data
spec:
  podSelector: {}
  policyTypes:
    - Ingress
    - Egress
```

`infra/k8s/namespaces/dissipate-ml.yaml`:

```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: dissipate-ml
  labels:
    app.kubernetes.io/managed-by: kubectl
    dissipate.io/namespace-type: ml
---
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: default-deny-all
  namespace: dissipate-ml
spec:
  podSelector: {}
  policyTypes:
    - Ingress
    - Egress
```

`infra/k8s/namespaces/dissipate-observability.yaml`:

```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: dissipate-observability
  labels:
    app.kubernetes.io/managed-by: kubectl
    dissipate.io/namespace-type: observability
---
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: default-deny-all
  namespace: dissipate-observability
spec:
  podSelector: {}
  policyTypes:
    - Ingress
    - Egress
```

- **Step 3: Write the apply script**

`infra/scripts/apply-namespaces.sh`:

```bash
#!/usr/bin/env bash
# infra/scripts/apply-namespaces.sh
# Creates all 6 dissipate namespaces with default-deny network policies.
# Idempotent: safe to re-run.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
NS_DIR="${SCRIPT_DIR}/../k8s/namespaces"

echo "Applying namespace manifests..."
kubectl apply -f "${NS_DIR}/dissipate-ingestion.yaml"
kubectl apply -f "${NS_DIR}/dissipate-workers.yaml"
kubectl apply -f "${NS_DIR}/dissipate-api.yaml"
kubectl apply -f "${NS_DIR}/dissipate-data.yaml"
kubectl apply -f "${NS_DIR}/dissipate-ml.yaml"
kubectl apply -f "${NS_DIR}/dissipate-observability.yaml"

echo ""
echo "Verifying namespaces..."
kubectl get namespaces | grep dissipate

echo ""
echo "Verifying default-deny policies..."
kubectl get networkpolicy -A | grep default-deny-all
```

```bash
chmod +x infra/scripts/apply-namespaces.sh
```

- **Step 4: Apply and verify**

```bash
bash infra/scripts/apply-namespaces.sh
```

Expected output:

```
namespace/dissipate-ingestion created
networkpolicy.networking.k8s.io/default-deny-all created
... (repeat for each namespace)

dissipate-api           Active   ...
dissipate-data          Active   ...
dissipate-ingestion     Active   ...
dissipate-ml            Active   ...
dissipate-observability Active   ...
dissipate-workers       Active   ...

dissipate-api           default-deny-all   ...
dissipate-data          default-deny-all   ...
dissipate-ingestion     default-deny-all   ...
dissipate-ml            default-deny-all   ...
dissipate-observability default-deny-all   ...
dissipate-workers       default-deny-all   ...
```

- **Step 5: Commit**

```bash
git add infra/k8s/namespaces/ infra/scripts/apply-namespaces.sh
git commit -m "chore(infra): add K8s namespace manifests with default-deny network policies"
```

---

## Task 6: Kubernetes Secret Structure

**Files:**

- Create: `infra/k8s/secrets/postgres-credentials.yaml`
- Create: `infra/k8s/secrets/redis-ephemeral-credentials.yaml`
- Create: `infra/k8s/secrets/redis-auth-credentials.yaml`

These manifests use placeholder values. In production, External Secrets Operator (ESO) synthesizes these from cloud KMS; in staging, Sealed Secrets are used. The manifest structure is the same — only the values differ. Never commit real credentials.

- **Step 1: Write the failing validation**

```bash
kubectl get secrets -n dissipate-data | grep -E "postgres|redis"
```

Expected before applying: no output.

- **Step 2: Write the secret manifests**

`infra/k8s/secrets/postgres-credentials.yaml`:

```yaml
# DO NOT commit real credentials. Replace placeholder values via ESO or Sealed Secrets.
# In production: managed by External Secrets Operator.
# In dev/staging: apply this placeholder then update with kubectl patch.
apiVersion: v1
kind: Secret
metadata:
  name: postgres-credentials
  namespace: dissipate-data
  labels:
    app.kubernetes.io/managed-by: kubectl
    dissipate.io/secret-type: database
type: Opaque
stringData:
  host: "timescaledb.dissipate-data.svc.cluster.local"
  port: "5432"
  database: "dissipate"
  username: "dissipate_worker"
  # Replace: kubectl patch secret postgres-credentials -n dissipate-data \
  #   --type=merge -p '{"stringData":{"password":"<real-password>"}}'
  password: "REPLACE_ME"
```

`infra/k8s/secrets/redis-ephemeral-credentials.yaml`:

```yaml
# redis-ephemeral: no-persistence Redis for Socket.IO adapter, rate limits, score cache
# Namespace: dissipate-data (the Secret lives here; referenced by ingestion/workers/api)
apiVersion: v1
kind: Secret
metadata:
  name: redis-ephemeral-credentials
  namespace: dissipate-data
  labels:
    app.kubernetes.io/managed-by: kubectl
    dissipate.io/secret-type: cache
type: Opaque
stringData:
  host: "redis-ephemeral.dissipate-data.svc.cluster.local"
  port: "6379"
  # auth_token: empty string in dev (no AUTH configured). Set in staging/prod.
  auth_token: ""
```

`infra/k8s/secrets/redis-auth-credentials.yaml`:

```yaml
# redis-auth: AOF-persistent Redis for session tokens and API key revocation sets
# Only dissipate-api namespace consumes this secret.
apiVersion: v1
kind: Secret
metadata:
  name: redis-auth-credentials
  namespace: dissipate-data
  labels:
    app.kubernetes.io/managed-by: kubectl
    dissipate.io/secret-type: session-store
type: Opaque
stringData:
  host: "redis-auth.dissipate-data.svc.cluster.local"
  port: "6379"
  auth_token: ""
```

- **Step 3: Apply and verify**

```bash
kubectl apply -f infra/k8s/secrets/postgres-credentials.yaml
kubectl apply -f infra/k8s/secrets/redis-ephemeral-credentials.yaml
kubectl apply -f infra/k8s/secrets/redis-auth-credentials.yaml

kubectl get secrets -n dissipate-data
```

Expected:

```
NAME                         TYPE     DATA   AGE
postgres-credentials         Opaque   5      ...
redis-auth-credentials       Opaque   3      ...
redis-ephemeral-credentials  Opaque   3      ...
```

- **Step 4: Commit**

```bash
git add infra/k8s/secrets/
git commit -m "chore(infra): add K8s secret structure for postgres and redis credentials (placeholder values)"
```

---

## Task 7: TimescaleDB StatefulSet

**Files:**

- Create: `infra/k8s/data/timescaledb-statefulset.yaml`

Resources match the spec table: 4 CPU / 16Gi at MVP. Liveness uses `pg_isready` exec probe. Uses `postgres-credentials` Secret.

- **Step 1: Write the failing validation**

```bash
kubectl get statefulset -n dissipate-data
```

Expected before applying: `No resources found`.

- **Step 2: Write the StatefulSet manifest**

```yaml
# infra/k8s/data/timescaledb-statefulset.yaml
apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: timescaledb
  namespace: dissipate-data
  labels:
    app: timescaledb
    app.kubernetes.io/component: database
spec:
  serviceName: timescaledb
  replicas: 1
  selector:
    matchLabels:
      app: timescaledb
  template:
    metadata:
      labels:
        app: timescaledb
    spec:
      containers:
        - name: timescaledb
          image: timescale/timescaledb-ha:pg16-latest
          ports:
            - containerPort: 5432
              name: postgres
          env:
            - name: POSTGRES_DB
              valueFrom:
                secretKeyRef:
                  name: postgres-credentials
                  key: database
            - name: POSTGRES_USER
              valueFrom:
                secretKeyRef:
                  name: postgres-credentials
                  key: username
            - name: POSTGRES_PASSWORD
              valueFrom:
                secretKeyRef:
                  name: postgres-credentials
                  key: password
          resources:
            requests:
              cpu: "4000m"
              memory: "16Gi"
            limits:
              cpu: "8000m"
              memory: "32Gi"
          livenessProbe:
            exec:
              command:
                - pg_isready
                - -U
                - $(POSTGRES_USER)
                - -d
                - $(POSTGRES_DB)
            initialDelaySeconds: 30
            periodSeconds: 15
            failureThreshold: 3
          readinessProbe:
            exec:
              command:
                - pg_isready
                - -U
                - $(POSTGRES_USER)
                - -d
                - $(POSTGRES_DB)
            initialDelaySeconds: 10
            periodSeconds: 10
            failureThreshold: 3
          volumeMounts:
            - name: data
              mountPath: /var/lib/postgresql/data
  volumeClaimTemplates:
    - metadata:
        name: data
      spec:
        accessModes: ["ReadWriteOnce"]
        resources:
          requests:
            storage: 100Gi
---
apiVersion: v1
kind: Service
metadata:
  name: timescaledb
  namespace: dissipate-data
  labels:
    app: timescaledb
spec:
  selector:
    app: timescaledb
  ports:
    - port: 5432
      targetPort: 5432
      name: postgres
  clusterIP: None   # Headless service for StatefulSet
---
# ClusterIP service used by pgBouncer to connect to TimescaleDB
apiVersion: v1
kind: Service
metadata:
  name: timescaledb-primary
  namespace: dissipate-data
  labels:
    app: timescaledb
spec:
  selector:
    app: timescaledb
  ports:
    - port: 5432
      targetPort: 5432
      name: postgres
  type: ClusterIP
```

- **Step 3: Apply and verify**

```bash
kubectl apply -f infra/k8s/data/timescaledb-statefulset.yaml
kubectl rollout status statefulset/timescaledb -n dissipate-data --timeout=120s
kubectl get pods -n dissipate-data -l app=timescaledb
```

Expected:

```
statefulset.apps/timescaledb successfully rolled out
NAME              READY   STATUS    RESTARTS   AGE
timescaledb-0     1/1     Running   0          ...
```

- **Step 4: Verify pg_isready passes**

```bash
kubectl exec -n dissipate-data timescaledb-0 -- pg_isready -U dissipate_worker -d dissipate
```

Expected: `timescaledb:5432 - accepting connections`

- **Step 5: Commit**

```bash
git add infra/k8s/data/timescaledb-statefulset.yaml
git commit -m "chore(infra): add TimescaleDB StatefulSet and Services in dissipate-data"
```

---

## Task 8: pgBouncer Deployment

**Files:**

- Create: `infra/k8s/data/pgbouncer-deployment.yaml`

> **Note:** The Bitnami pgBouncer image (`bitnami/pgbouncer`) is configured entirely via environment variables — the ConfigMap approach (using `pgbouncer.ini` and `userlist.txt`) is incompatible with this image. All pgBouncer settings are passed via env vars in the Deployment. The `pgbouncer-configmap.yaml` file listed in the file structure above is not created; that entry should be ignored.
>
> **Note on `auth_type`:** In dev, `PGBOUNCER_AUTH_TYPE=plain` is acceptable and allows plaintext password matching against the credentials in the Kubernetes Secret. Production should use `scram-sha-256`. Passwords must always come from the `postgres-credentials` Secret — never hardcoded. The old ConfigMap approach stored plaintext passwords in `userlist.txt` with `auth_type = md5`, which is incorrect: `md5` auth_type expects passwords pre-hashed as `md5<hex>`, not plaintext strings.

Transaction pool mode. Max 1000 client connections. Default pool size 20. Applications connect to pgBouncer on port 5432; pgBouncer connects to `timescaledb-primary:5432`.

- **Step 1: Write the failing validation**

```bash
kubectl get deployment pgbouncer -n dissipate-data 2>&1
```

Expected: `Error from server (NotFound)`.

- **Step 2: Write the Deployment**

```yaml
# infra/k8s/data/pgbouncer-deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: pgbouncer
  namespace: dissipate-data
  labels:
    app: pgbouncer
    app.kubernetes.io/component: connection-pooler
spec:
  replicas: 1   # MVP: 1 replica. Growth: 2. Scale: 4.
  selector:
    matchLabels:
      app: pgbouncer
  template:
    metadata:
      labels:
        app: pgbouncer
    spec:
      containers:
        - name: pgbouncer
          image: bitnami/pgbouncer:1.22.1
          ports:
            - containerPort: 5432
              name: pgbouncer
          env:
            - name: POSTGRESQL_HOST
              value: timescaledb-primary
            - name: POSTGRESQL_PORT
              value: "5432"
            - name: POSTGRESQL_DATABASE
              valueFrom:
                secretKeyRef:
                  name: postgres-credentials
                  key: database
            - name: PGBOUNCER_DATABASE
              valueFrom:
                secretKeyRef:
                  name: postgres-credentials
                  key: database
            - name: PGBOUNCER_POOL_MODE
              value: transaction
            - name: PGBOUNCER_MAX_CLIENT_CONN
              value: "1000"
            - name: PGBOUNCER_DEFAULT_POOL_SIZE
              value: "20"
            - name: PGBOUNCER_AUTH_TYPE
              value: plain   # dev: plain is acceptable; production: use scram-sha-256
            - name: POSTGRESQL_USERNAME
              valueFrom:
                secretKeyRef:
                  name: postgres-credentials
                  key: username
            - name: POSTGRESQL_PASSWORD
              valueFrom:
                secretKeyRef:
                  name: postgres-credentials
                  key: password
          resources:
            requests:
              cpu: "100m"
              memory: "128Mi"
            limits:
              cpu: "500m"
              memory: "256Mi"
          livenessProbe:
            tcpSocket:
              port: 5432
            initialDelaySeconds: 10
            periodSeconds: 15
            failureThreshold: 3
          readinessProbe:
            tcpSocket:
              port: 5432
            initialDelaySeconds: 5
            periodSeconds: 10
            failureThreshold: 3
---
apiVersion: v1
kind: Service
metadata:
  name: pgbouncer
  namespace: dissipate-data
  labels:
    app: pgbouncer
spec:
  selector:
    app: pgbouncer
  ports:
    - port: 5432
      targetPort: 5432
      name: pgbouncer
  type: ClusterIP
```

- **Step 3: Apply and verify**

```bash
kubectl apply -f infra/k8s/data/pgbouncer-deployment.yaml
kubectl rollout status deployment/pgbouncer -n dissipate-data --timeout=60s
kubectl get pods -n dissipate-data -l app=pgbouncer
```

Expected:

```
deployment.apps/pgbouncer successfully rolled out
NAME                         READY   STATUS    RESTARTS   AGE
pgbouncer-<hash>             1/1     Running   0          ...
```

- **Step 4: Verify pgBouncer is proxying to TimescaleDB**

```bash
kubectl exec -n dissipate-data deploy/pgbouncer -- \
  psql -h localhost -p 5432 -U dissipate_worker -d dissipate -tAc "SELECT 1"
```

Expected: `1`

- **Step 5: Commit**

```bash
git add infra/k8s/data/pgbouncer-deployment.yaml
git commit -m "chore(infra): add pgBouncer Deployment (transaction pool mode, max 1000 connections, Bitnami env-var config)"
```

---

## Task 9: redis-ephemeral Deployment (No Persistence)

**Files:**

- Create: `infra/k8s/data/redis-ephemeral-deployment.yaml`

No PVC. No AOF. `allkeys-lru` eviction. Serves Socket.IO adapter, rate limits, and score cache.

- **Step 1: Write the failing validation**

```bash
kubectl get deployment redis-ephemeral -n dissipate-data 2>&1
```

Expected: `Error from server (NotFound)`.

- **Step 2: Write the Deployment**

```yaml
# infra/k8s/data/redis-ephemeral-deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: redis-ephemeral
  namespace: dissipate-data
  labels:
    app: redis-ephemeral
    app.kubernetes.io/component: cache
    dissipate.io/persistence: "false"
spec:
  replicas: 1
  selector:
    matchLabels:
      app: redis-ephemeral
  template:
    metadata:
      labels:
        app: redis-ephemeral
    spec:
      containers:
        - name: redis
          image: redis:7.2-alpine
          command:
            - redis-server
            - --appendonly
            - "no"
            - --save
            - ""
            - --maxmemory
            - "2gb"
            - --maxmemory-policy
            - "allkeys-lru"
          ports:
            - containerPort: 6379
              name: redis
          resources:
            requests:
              cpu: "500m"
              memory: "1Gi"
            limits:
              cpu: "1000m"
              memory: "4Gi"
          livenessProbe:
            exec:
              command: ["redis-cli", "ping"]
            initialDelaySeconds: 10
            periodSeconds: 15
            failureThreshold: 3
          readinessProbe:
            exec:
              command: ["redis-cli", "ping"]
            initialDelaySeconds: 5
            periodSeconds: 10
            failureThreshold: 3
          # No volumeMounts: data is intentionally ephemeral
---
apiVersion: v1
kind: Service
metadata:
  name: redis-ephemeral
  namespace: dissipate-data
  labels:
    app: redis-ephemeral
spec:
  selector:
    app: redis-ephemeral
  ports:
    - port: 6379
      targetPort: 6379
      name: redis
  type: ClusterIP
```

- **Step 3: Apply and verify**

```bash
kubectl apply -f infra/k8s/data/redis-ephemeral-deployment.yaml
kubectl rollout status deployment/redis-ephemeral -n dissipate-data --timeout=60s
```

Expected: `deployment.apps/redis-ephemeral successfully rolled out`

- **Step 4: Verify no AOF configured**

```bash
kubectl exec -n dissipate-data deploy/redis-ephemeral -- redis-cli CONFIG GET appendonly
```

Expected:

```
1) "appendonly"
2) "no"
```

- **Step 5: Verify SET/GET roundtrip**

```bash
kubectl exec -n dissipate-data deploy/redis-ephemeral -- \
  redis-cli SET smoke-test "ok" EX 10
kubectl exec -n dissipate-data deploy/redis-ephemeral -- \
  redis-cli GET smoke-test
```

Expected: `OK` then `ok`

- **Step 6: Commit**

```bash
git add infra/k8s/data/redis-ephemeral-deployment.yaml
git commit -m "chore(infra): add redis-ephemeral Deployment (no persistence, allkeys-lru)"
```

---

## Task 10: redis-auth Deployment (AOF Persistence)

**Files:**

- Create: `infra/k8s/data/redis-auth-deployment.yaml`

Requires a PVC. AOF enabled with `appendfsync everysec`. `noeviction` policy — session tokens must not be silently dropped. Serves session tokens and API key revocation sets.

- **Step 1: Write the failing validation**

```bash
kubectl get deployment redis-auth -n dissipate-data 2>&1
```

Expected: `Error from server (NotFound)`.

- **Step 2: Write the Deployment**

```yaml
# infra/k8s/data/redis-auth-deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: redis-auth
  namespace: dissipate-data
  labels:
    app: redis-auth
    app.kubernetes.io/component: session-store
    dissipate.io/persistence: "aof"
spec:
  replicas: 1
  selector:
    matchLabels:
      app: redis-auth
  template:
    metadata:
      labels:
        app: redis-auth
    spec:
      containers:
        - name: redis
          image: redis:7.2-alpine
          command:
            - redis-server
            - --appendonly
            - "yes"
            - --appendfsync
            - "everysec"
            - --maxmemory
            - "1gb"
            - --maxmemory-policy
            - "noeviction"
            - --dir
            - /data
          ports:
            - containerPort: 6379
              name: redis
          resources:
            requests:
              cpu: "500m"
              memory: "1Gi"
            limits:
              cpu: "1000m"
              memory: "4Gi"
          livenessProbe:
            exec:
              command: ["redis-cli", "ping"]
            initialDelaySeconds: 10
            periodSeconds: 15
            failureThreshold: 3
          readinessProbe:
            exec:
              command: ["redis-cli", "ping"]
            initialDelaySeconds: 5
            periodSeconds: 10
            failureThreshold: 3
          volumeMounts:
            - name: redis-auth-data
              mountPath: /data
      volumes:
        - name: redis-auth-data
          persistentVolumeClaim:
            claimName: redis-auth-data
---
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: redis-auth-data
  namespace: dissipate-data
  labels:
    app: redis-auth
spec:
  accessModes: ["ReadWriteOnce"]
  resources:
    requests:
      storage: 10Gi
---
apiVersion: v1
kind: Service
metadata:
  name: redis-auth
  namespace: dissipate-data
  labels:
    app: redis-auth
spec:
  selector:
    app: redis-auth
  ports:
    - port: 6379
      targetPort: 6379
      name: redis
  type: ClusterIP
```

- **Step 3: Apply and verify**

```bash
kubectl apply -f infra/k8s/data/redis-auth-deployment.yaml
kubectl rollout status deployment/redis-auth -n dissipate-data --timeout=60s
```

Expected: `deployment.apps/redis-auth successfully rolled out`

- **Step 4: Verify AOF is enabled**

```bash
kubectl exec -n dissipate-data deploy/redis-auth -- redis-cli CONFIG GET appendonly
kubectl exec -n dissipate-data deploy/redis-auth -- redis-cli CONFIG GET appendfsync
```

Expected:

```
1) "appendonly"
2) "yes"
1) "appendfsync"
2) "everysec"
```

- **Step 5: Verify PVC is bound**

```bash
kubectl get pvc redis-auth-data -n dissipate-data
```

Expected: `STATUS: Bound`

- **Step 6: Commit**

```bash
git add infra/k8s/data/redis-auth-deployment.yaml
git commit -m "chore(infra): add redis-auth Deployment with AOF persistence (everysec) and PVC"
```

---

## Task 11: RabbitMQ Cluster Operator + RabbitmqCluster CR

**Files:**

- Create: `infra/scripts/install-rabbitmq-operator.sh`
- Create: `infra/k8s/data/rabbitmq-cluster.yaml`

RabbitMQ is self-managed via the Cluster Operator — NOT AmazonMQ (per ADR-004 and spec §7.2). MVP: 1 replica, classic queues. The CR creates a full RabbitMQ instance with the management plugin enabled and loads `definitions.json` via a ConfigMap.

- **Step 1: Write the failing validation**

```bash
kubectl get rabbitmqclusters -n dissipate-data 2>&1
```

Expected before operator install: `error: the server doesn't have a resource type "rabbitmqclusters"`.

- **Step 2: Write the operator install script**

```bash
#!/usr/bin/env bash
# infra/scripts/install-rabbitmq-operator.sh
# Installs RabbitMQ Cluster Operator into the cluster.
# Idempotent: safe to re-run.

set -euo pipefail

OPERATOR_VERSION="v2.9.0"

echo "Installing RabbitMQ Cluster Operator ${OPERATOR_VERSION}..."
kubectl apply -f "https://github.com/rabbitmq/cluster-operator/releases/download/${OPERATOR_VERSION}/cluster-operator.yml"

echo "Waiting for operator deployment..."
kubectl rollout status deployment/rabbitmq-cluster-operator \
  -n rabbitmq-system \
  --timeout=120s

echo "Verifying CRD registered..."
kubectl get crd rabbitmqclusters.rabbitmq.com

echo "RabbitMQ Cluster Operator ready."
```

```bash
chmod +x infra/scripts/install-rabbitmq-operator.sh
```

- **Step 3: Install the operator**

```bash
bash infra/scripts/install-rabbitmq-operator.sh
```

Expected final lines:

```
rabbitmqclusters.rabbitmq.com    2026-...
RabbitMQ Cluster Operator ready.
```

- **Step 4: Write the RabbitmqCluster CR**

```yaml
# infra/k8s/data/rabbitmq-cluster.yaml
# MVP: 1 replica (single node), classic queues.
# Growth: set replicas: 3, add quorum queue policy.
# Scale: add RabbitMQ Streams configuration.
apiVersion: rabbitmq.com/v1beta1
kind: RabbitmqCluster
metadata:
  name: dissipate-rabbitmq
  namespace: dissipate-data
  labels:
    app: rabbitmq
    app.kubernetes.io/component: message-broker
spec:
  replicas: 1

  image: rabbitmq:4-management

  resources:
    requests:
      cpu: "500m"
      memory: "1Gi"
    limits:
      cpu: "2000m"
      memory: "4Gi"

  persistence:
    storageClassName: ""   # Use cluster default StorageClass
    storage: 20Gi          # MVP. Growth: 50Gi per node.

  rabbitmq:
    additionalConfig: |
      default_vhost = dissipate
      default_user = dissipate_admin
      default_pass = CHANGE_ME_IN_PRODUCTION
      management.load_definitions = /etc/rabbitmq/definitions/definitions.json
      log.console = true
      log.console.level = warning

    additionalPlugins:
      - rabbitmq_management
      - rabbitmq_prometheus

  service:
    type: ClusterIP

  # Operator will create a Secret named dissipate-rabbitmq-default-user
  # with keys: username, password, host, port, vhost
  # Applications should read from that Secret, not hardcode credentials.
```

Note: The operator-generated Secret name follows the pattern `<cluster-name>-default-user`. Applications should use `dissipate-rabbitmq-default-user` for AMQP credentials.

- **Step 5: Apply the RabbitmqCluster CR**

```bash
kubectl apply -f infra/k8s/data/rabbitmq-cluster.yaml
```

- **Step 6: Wait for RabbitMQ to be ready**

```bash
kubectl wait rabbitmqcluster dissipate-rabbitmq \
  -n dissipate-data \
  --for=condition=AllReplicasReady \
  --timeout=180s

kubectl get pods -n dissipate-data -l app.kubernetes.io/name=dissipate-rabbitmq
```

Expected:

```
NAME                          READY   STATUS    RESTARTS   AGE
dissipate-rabbitmq-server-0   1/1     Running   0          ...
```

- **Step 7: Verify operator-generated secret**

```bash
kubectl get secret dissipate-rabbitmq-default-user -n dissipate-data -o jsonpath='{.data}' | \
  python3 -c "import sys,json,base64; d=json.load(sys.stdin); [print(k, base64.b64decode(v).decode()) for k,v in d.items()]"
```

Expected: output showing `username`, `password`, `host`, `port`, `vhost` keys with values.

- **Step 8: Commit**

```bash
git add infra/scripts/install-rabbitmq-operator.sh infra/k8s/data/rabbitmq-cluster.yaml
git commit -m "chore(infra): add RabbitMQ Cluster Operator install script and RabbitmqCluster CR"
```

---

## Task 12: Network Policies — Data Layer Ingress and Egress

**Files:**

- Create: `infra/k8s/network-policies/data-ingress.yaml`
- Create: `infra/k8s/network-policies/data-egress.yaml`

These policies supplement the default-deny-all policies created in Task 5. They implement the permitted flows from spec §2.2. Ingestion can write to port 5432 only via pgBouncer (not directly to TimescaleDB); the `timescaledb` pod only accepts connections from `pgbouncer` within `dissipate-data`.

- **Step 1: Write the failing validation**

```bash
# After applying default-deny, no traffic should flow into dissipate-data from other namespaces.
# This test verifies the deny works before we add explicit allows.
kubectl run test-pod --image=busybox:1.36 --rm -it -n dissipate-ingestion \
  --restart=Never -- \
  nc -zw3 pgbouncer.dissipate-data.svc.cluster.local 5432 2>&1 | tail -1
```

Expected with only default-deny: `nc: bad address 'pgbouncer.dissipate-data.svc.cluster.local'` or connection timeout (DNS may resolve but TCP blocked).

- **Step 2: Write the data-layer ingress NetworkPolicy**

```yaml
# infra/k8s/network-policies/data-ingress.yaml
# Permits the flows listed in spec §2.2.
# All traffic not listed here is blocked by the default-deny-all policy in each namespace.

# ============================================================
# Allow dissipate-ingestion → pgBouncer (port 5432)
# ============================================================
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: allow-ingestion-to-pgbouncer
  namespace: dissipate-data
spec:
  podSelector:
    matchLabels:
      app: pgbouncer
  policyTypes:
    - Ingress
  ingress:
    - from:
        - namespaceSelector:
            matchLabels:
              kubernetes.io/metadata.name: dissipate-ingestion
      ports:
        - port: 5432
---
# ============================================================
# Allow dissipate-workers → pgBouncer (port 5432)
# ============================================================
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: allow-workers-to-pgbouncer
  namespace: dissipate-data
spec:
  podSelector:
    matchLabels:
      app: pgbouncer
  policyTypes:
    - Ingress
  ingress:
    - from:
        - namespaceSelector:
            matchLabels:
              kubernetes.io/metadata.name: dissipate-workers
      ports:
        - port: 5432
---
# ============================================================
# Allow dissipate-api → pgBouncer (port 5432)
# ============================================================
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: allow-api-to-pgbouncer
  namespace: dissipate-data
spec:
  podSelector:
    matchLabels:
      app: pgbouncer
  policyTypes:
    - Ingress
  ingress:
    - from:
        - namespaceSelector:
            matchLabels:
              kubernetes.io/metadata.name: dissipate-api
      ports:
        - port: 5432
---
# ============================================================
# Allow dissipate-ml → pgBouncer (port 5432)
# ============================================================
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: allow-ml-to-pgbouncer
  namespace: dissipate-data
spec:
  podSelector:
    matchLabels:
      app: pgbouncer
  policyTypes:
    - Ingress
  ingress:
    - from:
        - namespaceSelector:
            matchLabels:
              kubernetes.io/metadata.name: dissipate-ml
      ports:
        - port: 5432
---
# ============================================================
# pgBouncer → TimescaleDB (internal within dissipate-data)
# Only pgBouncer may reach TimescaleDB on port 5432.
# ============================================================
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: allow-pgbouncer-to-timescaledb
  namespace: dissipate-data
spec:
  podSelector:
    matchLabels:
      app: timescaledb
  policyTypes:
    - Ingress
  ingress:
    - from:
        - podSelector:
            matchLabels:
              app: pgbouncer
      ports:
        - port: 5432
---
# ============================================================
# Allow ingestion/workers/api/ml → redis-ephemeral (port 6379)
# ============================================================
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: allow-clients-to-redis-ephemeral
  namespace: dissipate-data
spec:
  podSelector:
    matchLabels:
      app: redis-ephemeral
  policyTypes:
    - Ingress
  ingress:
    - from:
        - namespaceSelector:
            matchLabels:
              kubernetes.io/metadata.name: dissipate-ingestion
        - namespaceSelector:
            matchLabels:
              kubernetes.io/metadata.name: dissipate-workers
        - namespaceSelector:
            matchLabels:
              kubernetes.io/metadata.name: dissipate-api
        - namespaceSelector:
            matchLabels:
              kubernetes.io/metadata.name: dissipate-ml
      ports:
        - port: 6379
---
# ============================================================
# Allow dissipate-api → redis-auth (port 6379)
# ONLY dissipate-api may access session store.
# ============================================================
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: allow-api-to-redis-auth
  namespace: dissipate-data
spec:
  podSelector:
    matchLabels:
      app: redis-auth
  policyTypes:
    - Ingress
  ingress:
    - from:
        - namespaceSelector:
            matchLabels:
              kubernetes.io/metadata.name: dissipate-api
      ports:
        - port: 6379
---
# ============================================================
# Allow ingestion/workers/api/ml → RabbitMQ (port 5672)
# ============================================================
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: allow-clients-to-rabbitmq
  namespace: dissipate-data
spec:
  podSelector:
    matchLabels:
      app.kubernetes.io/name: dissipate-rabbitmq
  policyTypes:
    - Ingress
  ingress:
    - from:
        - namespaceSelector:
            matchLabels:
              kubernetes.io/metadata.name: dissipate-ingestion
        - namespaceSelector:
            matchLabels:
              kubernetes.io/metadata.name: dissipate-workers
        - namespaceSelector:
            matchLabels:
              kubernetes.io/metadata.name: dissipate-api
        - namespaceSelector:
            matchLabels:
              kubernetes.io/metadata.name: dissipate-ml
      ports:
        - port: 5672
---
# ============================================================
# Allow dissipate-observability → dissipate-data scrape targets
# ============================================================
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: allow-observability-scrape
  namespace: dissipate-data
spec:
  podSelector: {}
  policyTypes:
    - Ingress
  ingress:
    - from:
        - namespaceSelector:
            matchLabels:
              kubernetes.io/metadata.name: dissipate-observability
      ports:
        - port: 9090   # Prometheus exporter metrics
        - port: 15692  # RabbitMQ Prometheus plugin
```

- **Step 3: Write the data-layer egress NetworkPolicy**

```yaml
# infra/k8s/network-policies/data-egress.yaml
# dissipate-data components initiate no outbound connections.
# Only DNS (kube-dns) is permitted; everything else is blocked.

apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: allow-dns-egress
  namespace: dissipate-data
spec:
  podSelector: {}
  policyTypes:
    - Egress
  egress:
    - to:
        - namespaceSelector:
            matchLabels:
              kubernetes.io/metadata.name: kube-system
      ports:
        - port: 53
          protocol: UDP
        - port: 53
          protocol: TCP
---
# pgBouncer → TimescaleDB egress (internal pod-to-pod within dissipate-data)
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: allow-pgbouncer-egress-to-timescaledb
  namespace: dissipate-data
spec:
  podSelector:
    matchLabels:
      app: pgbouncer
  policyTypes:
    - Egress
  egress:
    - to:
        - podSelector:
            matchLabels:
              app: timescaledb
      ports:
        - port: 5432
```

- **Step 4: Apply network policies**

```bash
kubectl apply -f infra/k8s/network-policies/data-ingress.yaml
kubectl apply -f infra/k8s/network-policies/data-egress.yaml

kubectl get networkpolicy -n dissipate-data
```

Expected: 10+ NetworkPolicy objects listed including `allow-ingestion-to-pgbouncer`, `allow-pgbouncer-to-timescaledb`, `allow-api-to-redis-auth`, etc.

- **Step 5: Verify ingestion namespace can reach pgBouncer**

```bash
kubectl run nettest --image=busybox:1.36 --rm -it -n dissipate-ingestion \
  --restart=Never -- \
  nc -zw5 pgbouncer.dissipate-data.svc.cluster.local 5432 && echo "OPEN" || echo "BLOCKED"
```

Expected: `OPEN`

- **Step 6: Verify dissipate-ingestion cannot reach redis-auth**

```bash
kubectl run nettest --image=busybox:1.36 --rm -it -n dissipate-ingestion \
  --restart=Never -- \
  nc -zw3 redis-auth.dissipate-data.svc.cluster.local 6379 && echo "OPEN" || echo "BLOCKED"
```

Expected: `BLOCKED` (ingestion namespace has no policy allowing access to redis-auth)

- **Step 7: Commit**

```bash
git add infra/k8s/network-policies/
git commit -m "chore(infra): add data-layer NetworkPolicies (explicit allow, default deny)"
```

---

## Task 13: Data Layer Apply Script

**Files:**

- Create: `infra/scripts/apply-data-layer.sh`
- **Step 1: Write the script**

```bash
#!/usr/bin/env bash
# infra/scripts/apply-data-layer.sh
# Applies all data-layer manifests in dependency order.
# Prerequisites: namespaces created (apply-namespaces.sh), RabbitMQ operator installed.
# Idempotent: safe to re-run.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
K8S_DIR="${SCRIPT_DIR}/../k8s"

echo "=== Applying Kubernetes Secrets ==="
kubectl apply -f "${K8S_DIR}/secrets/postgres-credentials.yaml"
kubectl apply -f "${K8S_DIR}/secrets/redis-ephemeral-credentials.yaml"
kubectl apply -f "${K8S_DIR}/secrets/redis-auth-credentials.yaml"

echo ""
echo "=== Applying Data Layer Deployments ==="
kubectl apply -f "${K8S_DIR}/data/timescaledb-statefulset.yaml"
kubectl apply -f "${K8S_DIR}/data/pgbouncer-deployment.yaml"
kubectl apply -f "${K8S_DIR}/data/redis-ephemeral-deployment.yaml"
kubectl apply -f "${K8S_DIR}/data/redis-auth-deployment.yaml"
kubectl apply -f "${K8S_DIR}/data/rabbitmq-cluster.yaml"

echo ""
echo "=== Applying Network Policies ==="
kubectl apply -f "${K8S_DIR}/network-policies/data-ingress.yaml"
kubectl apply -f "${K8S_DIR}/network-policies/data-egress.yaml"

echo ""
echo "=== Waiting for rollouts ==="
kubectl rollout status statefulset/timescaledb -n dissipate-data --timeout=120s
kubectl rollout status deployment/pgbouncer -n dissipate-data --timeout=60s
kubectl rollout status deployment/redis-ephemeral -n dissipate-data --timeout=60s
kubectl rollout status deployment/redis-auth -n dissipate-data --timeout=60s
kubectl wait rabbitmqcluster dissipate-rabbitmq \
  -n dissipate-data \
  --for=condition=AllReplicasReady \
  --timeout=180s

echo ""
echo "=== Data layer status ==="
kubectl get all -n dissipate-data

echo ""
echo "Data layer apply complete."
```

```bash
chmod +x infra/scripts/apply-data-layer.sh
```

- **Step 2: Run the full apply**

```bash
bash infra/scripts/apply-data-layer.sh
```

Expected final lines: all rollouts succeeded, `kubectl get all -n dissipate-data` shows all pods Running.

- **Step 3: Commit**

```bash
git add infra/scripts/apply-data-layer.sh
git commit -m "chore(infra): add apply-data-layer.sh script for idempotent data layer deployment"
```

---

## Task 14: End-to-End Connectivity Smoke Test (Kubernetes)

**Files:**

- Create: `infra/scripts/k8s-smoke-test.sh`
- **Step 1: Write the K8s smoke test**

```bash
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
    echo "FAIL: $name — got: $result"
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
  echo "FAIL: rabbitmq — no pod found"
  ((FAIL++))
fi

# Network policy: ingestion CAN reach pgBouncer
result=$(kubectl run nettest-allow --image=busybox:1.36 --rm -q \
  --restart=Never -n dissipate-ingestion \
  --command -- nc -zw5 pgbouncer.dissipate-data.svc.cluster.local 5432 2>&1 && echo "OPEN" || echo "BLOCKED")
check "ingestion→pgbouncer allowed" "$result" "OPEN"

# Network policy: ingestion CANNOT reach redis-auth
result=$(kubectl run nettest-deny --image=busybox:1.36 --rm -q \
  --restart=Never -n dissipate-ingestion \
  --command -- nc -zw3 redis-auth.dissipate-data.svc.cluster.local 6379 2>&1 && echo "OPEN" || echo "BLOCKED")
check "ingestion→redis-auth blocked" "$result" "BLOCKED"

echo ""
echo "Results: ${PASS} passed, ${FAIL} failed"
[ "$FAIL" -eq 0 ]
```

```bash
chmod +x infra/scripts/k8s-smoke-test.sh
```

- **Step 2: Run the smoke test**

```bash
bash infra/scripts/k8s-smoke-test.sh
```

Expected output: all checks `PASS`, final line `Results: 11 passed, 0 failed`.

- **Step 3: Commit**

```bash
git add infra/scripts/k8s-smoke-test.sh
git commit -m "chore(infra): add K8s data-layer smoke test script"
```

---

## Self-Review

**Spec coverage check:**


| Spec requirement                                                              | Task covering it                                                                              |
| ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| 6 namespaces with default-deny NetworkPolicy                                  | Task 5                                                                                        |
| TimescaleDB StatefulSet in dissipate-data                                     | Task 7                                                                                        |
| pgBouncer transaction pool mode, max 1000 connections                         | Task 8                                                                                        |
| redis-ephemeral (no persistence)                                              | Task 9                                                                                        |
| redis-auth (AOF, everysec) + PVC                                              | Task 10                                                                                       |
| `redis-ephemeral-credentials` K8s Secret                                      | Task 6                                                                                        |
| `redis-auth-credentials` K8s Secret                                           | Task 6                                                                                        |
| `postgres-credentials` K8s Secret                                             | Task 6                                                                                        |
| RabbitMQ Cluster Operator (self-managed, NOT AmazonMQ)                        | Task 11                                                                                       |
| RabbitMQ queue topology including `q.feature.cognitive` (not `q.feature.llm`) | Task 3, Task 11                                                                               |
| All queues have DLQs via `x-dead-letter-exchange`                             | Task 3                                                                                        |
| Network policy: only ingestion/workers/api/ml → data layer port 5432          | Task 12                                                                                       |
| Network policy: only api → redis-auth port 6379                               | Task 12                                                                                       |
| Network policy: dissipate-data initiates no outbound connections              | Task 12                                                                                       |
| compress_after ≥ 2× chunk interval (observations: 14 days, events: 2 days)    | Task 2 (commented SQL, documented)                                                            |
| pgvector extension + HNSW index                                               | Task 2                                                                                        |
| Docker Compose local dev stack                                                | Tasks 1, 4                                                                                    |
| Smoke tests                                                                   | Tasks 4, 14                                                                                   |
| EU region primary (ADR-015)                                                   | Noted in TimescaleDB manifest StorageClass; deployment region is a Terraform concern (Plan B) |


**Constraints verified:**

- GPU ResourceQuota (14 units): Plan B scope — not in this plan.
- KEDA `q.feature.cognitive`: Task 3 creates this queue. KEDA ScaledObject itself is Plan B scope.
- `redis-ephemeral-credentials` and `redis-auth-credentials` as separate K8s secrets: Task 6 ✓
- pgBouncer transaction pool mode, max 1000 client connections: Task 8 ✓
- compress_after ≥ 14 days for observations, ≥ 2 days for events: Task 2 SQL comments document this; the policy itself is commented out per ADR-002 Stage 1 (no compression at MVP) ✓

**Placeholder scan:** No TBD, TODO, or "implement later" placeholders found. SQL, YAML, and shell code is complete and immediately runnable in every step.

**Type consistency:** No type definitions or function signatures to cross-check (infrastructure manifests, not application code).

---

## Plan B Scope (Not in This Plan)

The following items are deferred to the Infrastructure Plan B document:

- **KEDA ScaledObjects** for all workers (queue-depth autoscaling, GPU utilization scaling, WebSocket connection scaling)
- **Linkerd service mesh** installation and mTLS injection
- **GPU ResourceQuota** (14 units: CLIP×5 + Stego×5 + Ollama×2 + 2 buffer) and LimitRange in `dissipate-ml`
- **NVIDIA GPU Operator** and DCGM Exporter DaemonSet
- **Terraform IaC modules** (`kubernetes-cluster`, `gpu-node-pool`, `timescaledb`, `redis`, `rabbitmq`, `networking`, `kms`)
- **Observability stack**: OTEL Collector DaemonSet, Prometheus StatefulSet, Grafana Deployment, Loki StatefulSet, Alertmanager
- **SPIFFE/SPIRE** Server StatefulSet and Agent DaemonSet
- **External Secrets Operator** ClusterSecretStore and ExternalSecret CRDs (replaces the placeholder Secret manifests in Task 6)
- **HPA / PodDisruptionBudgets** for all Deployments
- **TopologySpreadConstraints** for multi-AZ deployments
- **Helm chart structure** (`charts/dissipate/` umbrella chart and all subcharts)
- **GitHub Actions CI/CD pipelines** (TypeScript, Python, extension, Terraform)

