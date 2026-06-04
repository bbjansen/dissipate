# Shield Worker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the Shield worker — a Python service that consumes alerts from `q.alert.push`, matches them against authenticated users' social graphs, deduplicates within a 15-minute window, and publishes personalized push messages to `q.push.deliver`.

**Architecture:** The Shield worker subscribes to `q.alert.push` via aio-pika. For each incoming alert (score_update, campaign_alert, etc.), a matcher queries the `user_graph` table to find users who have the flagged entity in their graph. A deduplicator backed by Redis TTL keys prevents the same (user_id, alert_type, entity_id) combination from firing more than once per 15-minute window. Matched and deduplicated alerts are transformed into personalized push messages and published to `q.push.deliver`.

**Assumptions:** Plan 1 (push infrastructure) is already implemented — `q.push.deliver` queue exists, `user_subscriptions` table exists, `push_notification_log` table exists.

**Tech Stack:** Python 3.11+, aio-pika 9.4.3, asyncpg 0.29.0, pydantic 2.11.4, structlog 24.4.0, redis 5.0.7 (aioredis).

**Spec:** `docs/superpowers/specs/2026-05-20-shield-push-notifications-design.md`

---

## File Structure

```
services/shield/
├── src/
│   └── shield_worker/
│       ├── __init__.py
│       ├── __main__.py        # Entry point: python -m shield_worker
│       ├── config.py          # Environment-based configuration
│       ├── worker.py          # RabbitMQ consumer — orchestrates matching + publishing
│       ├── matcher.py         # Graph matching logic (score_update, campaign_alert)
│       ├── dedup.py           # Redis-based deduplication (15 min TTL)
│       └── models.py          # Pydantic schemas (incoming alerts, outgoing push messages)
├── tests/
│   ├── __init__.py
│   ├── conftest.py            # Shared fixtures (mock pool, mock redis)
│   ├── test_models.py         # Pydantic model validation
│   ├── test_dedup.py          # Deduplication logic
│   ├── test_matcher.py        # Graph matching logic
│   └── test_worker.py         # Worker integration (message flow end-to-end)
├── pyproject.toml
└── Dockerfile
```

**Database migration** (Drizzle, in `infrastructure/database/schema/`):

```
infrastructure/database/schema/
├── user-graph.schema.ts       # New: user_graph table
```

---

## Task 1: Project Scaffolding

**Files:**

- Create: `services/shield/pyproject.toml`
- Create: `services/shield/src/shield_worker/__init__.py`
- Create: `services/shield/tests/__init__.py`
- Create: `services/shield/tests/conftest.py`
- Create: `services/shield/Dockerfile`

- [ ] **Step 1: Create pyproject.toml**

```toml
[build-system]
requires = ["setuptools==75.8.2", "wheel==0.45.1"]
build-backend = "setuptools.build_meta"

[project]
name = "shield-worker"
version = "0.1.0"
requires-python = ">=3.11"
dependencies = [
    "aio-pika==9.4.3",
    "asyncpg==0.29.0",
    "pydantic==2.11.4",
    "structlog==24.4.0",
    "redis[hiredis]==5.0.7",
]

[project.optional-dependencies]
dev = [
    "pytest==8.2.2",
    "pytest-asyncio==0.23.8",
    "pytest-mock==3.14.0",
]

[tool.setuptools.packages.find]
where = ["src"]

[tool.pytest.ini_options]
asyncio_mode = "auto"
testpaths = ["tests"]
```

- [ ] **Step 2: Create Dockerfile**

```dockerfile
FROM python:3.11-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends gcc libpq-dev \
    && rm -rf /var/lib/apt/lists/*

COPY services/shield/pyproject.toml /app/worker/pyproject.toml
COPY services/shield/src /app/worker/src
RUN pip install --no-cache-dir /app/worker

COPY services/shared/dissipate_shared /app/lib/dissipate_shared
COPY services/worker-shared /app/lib/shared

ENV PYTHONPATH="/app/lib:/app/worker/src"
ENV PYTHONUNBUFFERED=1

CMD ["python", "-m", "shield_worker"]
```

- [ ] **Step 3: Create `src/shield_worker/__init__.py`**

```python
# SPDX-License-Identifier: AGPL-3.0-only
```

- [ ] **Step 4: Create `tests/__init__.py`**

```python

```

- [ ] **Step 5: Create `tests/conftest.py`**

```python
# SPDX-License-Identifier: AGPL-3.0-only
"""Shared test fixtures for Shield worker tests."""
from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock

import pytest


@pytest.fixture
def mock_pool():
    """Mock asyncpg connection pool."""
    pool = AsyncMock()
    conn = AsyncMock()
    pool.acquire.return_value.__aenter__ = AsyncMock(return_value=conn)
    pool.acquire.return_value.__aexit__ = AsyncMock(return_value=False)
    return pool, conn


@pytest.fixture
def mock_redis():
    """Mock Redis client with get/setex support."""
    r = AsyncMock()
    r.get = AsyncMock(return_value=None)
    r.setex = AsyncMock()
    return r
```

- [ ] **Step 6: Add shield service to docker-compose.dev.yml**

Add under the `# ── Application services` section:

```yaml
shield:
  build:
    context: .
    dockerfile: services/shield/Dockerfile
  container_name: dissipate-shield
  environment:
    DATABASE_URL: postgresql://dissipate:dissipate_dev@postgres:5432/dissipate_dev
    RABBITMQ_URL: amqp://dissipate_dev:dissipate_dev@rabbitmq:5672/dissipate
    REDIS_URL: redis://redis-ephemeral:6379
  depends_on:
    postgres:
      condition: service_healthy
    rabbitmq:
      condition: service_healthy
    redis-ephemeral:
      condition: service_healthy
  restart: unless-stopped
  networks:
    - dissipate-dev
```

- [ ] **Step 7: Install dev dependencies and verify**

Run:

```bash
cd services/shield && pip install -e ".[dev]"
```

Expected: Clean install, no errors.

- [ ] **Step 8: Commit**

```bash
git add services/shield/ docker-compose.dev.yml
git commit -m "chore: scaffold shield worker service"
```

---

## Task 2: Database Migration — user_graph Table

**Files:**

- Create: `infrastructure/database/schema/user-graph.schema.ts`
- Modify: `infrastructure/database/schema/index.ts`

- [ ] **Step 1: Create user-graph.schema.ts**

```typescript
import { pgTable, uuid, text, timestamp, smallint, index, uniqueIndex } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { platformTypeEnum } from './enums.schema';

export const userGraph = pgTable(
  'user_graph',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    user_id: uuid('user_id').notNull(),
    platform: platformTypeEnum('platform').notNull(),
    target_author_id: text('target_author_id').notNull(),
    relationship: text('relationship').notNull(), // 'follows' | 'followed_by' | 'interaction'
    discovered_at: timestamp('discovered_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
    hop_depth: smallint('hop_depth').notNull().default(0),
    source: text('source').notNull().default('graph_sync'), // 'graph_sync' | 'extension' | 'passive'
  },
  (table) => ({
    userTargetIdx: uniqueIndex('idx_user_graph_user_target').on(
      table.user_id,
      table.target_author_id
    ),
    targetAuthorIdx: index('idx_user_graph_target_author').on(table.target_author_id),
    userRelationshipIdx: index('idx_user_graph_user_relationship').on(
      table.user_id,
      table.relationship
    ),
  })
);
```

- [ ] **Step 2: Export from index.ts**

Add to `infrastructure/database/schema/index.ts`:

```typescript
export * from './user-graph.schema';
```

- [ ] **Step 3: Run migration**

Run:

```bash
cd /path/to/project && pnpm run db:generate && pnpm run db:migrate
```

Expected: Migration applies cleanly, `user_graph` table created with the three indexes.

- [ ] **Step 4: Verify table exists**

Run a quick check:

```bash
psql "$DATABASE_URL" -c "\d user_graph"
```

Expected: Table columns match the schema definition.

- [ ] **Step 5: Commit**

```bash
git add infrastructure/database/schema/user-graph.schema.ts infrastructure/database/schema/index.ts
git commit -m "feat(db): add user_graph table for Shield social graph matching"
```

---

## Task 3: Pydantic Models

**Files:**

- Create: `services/shield/src/shield_worker/models.py`
- Create: `services/shield/tests/test_models.py`

- [ ] **Step 1: Write the failing tests**

Create `services/shield/tests/test_models.py`:

```python
# SPDX-License-Identifier: AGPL-3.0-only
"""Tests for Shield worker Pydantic models."""
from __future__ import annotations

import json
from datetime import datetime, timezone

import pytest
from pydantic import ValidationError


def test_incoming_score_update_parses():
    from shield_worker.models import IncomingAlert

    raw = {
        "alert_type": "score_update",
        "entity_type": "account",
        "entity_id": "abc123_hashed",
        "severity": "high",
        "title": "Account flagged",
        "body": "Automation score 0.91",
        "scores": {"automation": 0.91, "coordination": 0.45},
    }
    alert = IncomingAlert.model_validate(raw)
    assert alert.alert_type == "score_update"
    assert alert.entity_id == "abc123_hashed"
    assert alert.severity == "high"
    assert alert.scores["automation"] == 0.91


def test_incoming_campaign_alert_parses():
    from shield_worker.models import IncomingAlert

    raw = {
        "alert_type": "campaign_detected",
        "entity_type": "campaign",
        "entity_id": "550e8400-e29b-41d4-a716-446655440000",
        "severity": "high",
        "title": "Campaign detected",
        "body": "5 coordinated accounts",
        "scores": {"confidence": 0.82},
        "campaign": {
            "campaign_id": "550e8400-e29b-41d4-a716-446655440000",
            "member_count": 5,
            "signal_count": 12,
        },
    }
    alert = IncomingAlert.model_validate(raw)
    assert alert.alert_type == "campaign_detected"
    assert alert.campaign is not None
    assert alert.campaign["member_count"] == 5


def test_incoming_alert_rejects_missing_fields():
    from shield_worker.models import IncomingAlert

    with pytest.raises(ValidationError):
        IncomingAlert.model_validate({"alert_type": "score_update"})


def test_shield_push_message_serializes():
    from shield_worker.models import ShieldPushMessage

    msg = ShieldPushMessage(
        user_id="550e8400-e29b-41d4-a716-446655440000",
        alert_type="shield_bot_follower",
        severity="high",
        title="Suspicious account in your network",
        body="An account you follow was flagged as coordinated (score: 0.82)",
        entity_id="abc123_hashed",
        entity_type="account",
        action_url="/accounts?id=abc123",
        channels=["web_push", "extension"],
        metadata={
            "scores": {"automation": 0.45, "coordination": 0.82},
            "relationship": "follows",
            "campaign_id": None,
        },
    )
    data = json.loads(msg.model_dump_json())
    assert data["user_id"] == "550e8400-e29b-41d4-a716-446655440000"
    assert data["alert_type"] == "shield_bot_follower"
    assert data["channels"] == ["web_push", "extension"]
    assert "created_at" in data


def test_shield_push_message_default_channels():
    from shield_worker.models import ShieldPushMessage

    msg = ShieldPushMessage(
        user_id="550e8400-e29b-41d4-a716-446655440000",
        alert_type="shield_suspicious_interaction",
        severity="medium",
        title="Flagged interaction",
        body="An account you interacted with was flagged",
        entity_id="xyz789",
        entity_type="account",
        action_url="/accounts?id=xyz789",
    )
    assert msg.channels == ["web_push", "extension"]
    assert msg.metadata == {}


def test_shield_alert_type_enum_values():
    from shield_worker.models import ShieldAlertType

    assert ShieldAlertType.BOT_FOLLOWER == "shield_bot_follower"
    assert ShieldAlertType.CAMPAIGN_EXPOSURE == "shield_campaign_exposure"
    assert ShieldAlertType.SUSPICIOUS_INTERACTION == "shield_suspicious_interaction"
    assert ShieldAlertType.NEW_THREAT_FOLLOWER == "shield_new_threat_follower"
    assert ShieldAlertType.GRAPH_SCAN_COMPLETE == "shield_graph_scan_complete"


def test_severity_enum_ordering():
    from shield_worker.models import Severity

    assert Severity.CRITICAL.rank > Severity.HIGH.rank
    assert Severity.HIGH.rank > Severity.MEDIUM.rank
    assert Severity.MEDIUM.rank > Severity.LOW.rank


def test_severity_meets_threshold():
    from shield_worker.models import Severity

    assert Severity.HIGH.meets_threshold(Severity.MEDIUM)
    assert Severity.HIGH.meets_threshold(Severity.HIGH)
    assert not Severity.LOW.meets_threshold(Severity.MEDIUM)
```

- [ ] **Step 2: Run the tests — expect failures**

Run:

```bash
cd services/shield && python -m pytest tests/test_models.py -v
```

Expected: `ModuleNotFoundError` — `shield_worker.models` does not exist yet.

- [ ] **Step 3: Implement models.py**

Create `services/shield/src/shield_worker/models.py`:

```python
# SPDX-License-Identifier: AGPL-3.0-only
"""Pydantic models for Shield worker — incoming alerts and outgoing push messages."""
from __future__ import annotations

from datetime import datetime, timezone
from enum import Enum
from typing import Any, Optional

from pydantic import BaseModel, Field


# ── Enums ────────────────────────────────────────────────────────────────────


class ShieldAlertType(str, Enum):
    """Shield-specific alert types published to q.push.deliver."""

    BOT_FOLLOWER = "shield_bot_follower"
    CAMPAIGN_EXPOSURE = "shield_campaign_exposure"
    SUSPICIOUS_INTERACTION = "shield_suspicious_interaction"
    NEW_THREAT_FOLLOWER = "shield_new_threat_follower"
    GRAPH_SCAN_COMPLETE = "shield_graph_scan_complete"


class Severity(str, Enum):
    """Alert severity levels with comparable ordering."""

    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"

    @property
    def rank(self) -> int:
        return {"low": 0, "medium": 1, "high": 2, "critical": 3}[self.value]

    def meets_threshold(self, threshold: Severity) -> bool:
        """Return True if this severity is >= the given threshold."""
        return self.rank >= threshold.rank


# ── Minimum severity per alert type ──────────────────────────────────────────

ALERT_TYPE_MIN_SEVERITY: dict[ShieldAlertType, Severity] = {
    ShieldAlertType.BOT_FOLLOWER: Severity.MEDIUM,
    ShieldAlertType.CAMPAIGN_EXPOSURE: Severity.HIGH,
    ShieldAlertType.SUSPICIOUS_INTERACTION: Severity.MEDIUM,
    ShieldAlertType.NEW_THREAT_FOLLOWER: Severity.HIGH,
    ShieldAlertType.GRAPH_SCAN_COMPLETE: Severity.LOW,
}


# ── Incoming alert from q.alert.push ────────────────────────────────────────


class IncomingAlert(BaseModel):
    """Alert consumed from q.alert.push.

    Produced by the ML ensemble (score_update), campaign detection
    (campaign_detected), or graph features (edge alerts).
    """

    alert_type: str
    entity_type: str
    entity_id: str
    severity: str
    title: str
    body: str
    scores: dict[str, float] = Field(default_factory=dict)
    campaign: Optional[dict[str, Any]] = None


# ── Outgoing push message to q.push.deliver ─────────────────────────────────


class ShieldPushMessage(BaseModel):
    """Personalized push message published to q.push.deliver.

    One message per (user, alert) pair after dedup and preference checks.
    """

    user_id: str
    alert_type: str
    severity: str
    title: str
    body: str
    entity_id: str
    entity_type: str
    action_url: str
    channels: list[str] = Field(default_factory=lambda: ["web_push", "extension"])
    metadata: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
```

- [ ] **Step 4: Run the tests — expect all green**

Run:

```bash
cd services/shield && python -m pytest tests/test_models.py -v
```

Expected: All 7 tests pass.

- [ ] **Step 5: Commit**

```bash
git add services/shield/src/shield_worker/models.py services/shield/tests/test_models.py
git commit -m "feat(shield): add Pydantic models for incoming alerts and push messages"
```

---

## Task 4: Configuration

**Files:**

- Create: `services/shield/src/shield_worker/config.py`

- [ ] **Step 1: Implement config.py**

```python
# SPDX-License-Identifier: AGPL-3.0-only
"""Environment-based configuration for the Shield worker."""
from __future__ import annotations

import os


def get_rabbitmq_url() -> str:
    return os.environ.get(
        "RABBITMQ_URL",
        "amqp://dissipate_dev:dissipate_dev@localhost:5672/dissipate",
    )


def get_database_url() -> str:
    return os.environ.get(
        "DATABASE_URL",
        "postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_dev",
    )


def get_redis_url() -> str:
    return os.environ.get("REDIS_URL", "redis://localhost:6379")


def get_prefetch_count() -> int:
    return int(os.environ.get("SHIELD_PREFETCH_COUNT", "10"))


def get_dedup_window_seconds() -> int:
    """Deduplication window in seconds. Default: 900 (15 minutes)."""
    return int(os.environ.get("SHIELD_DEDUP_WINDOW_S", "900"))


def get_db_pool_min() -> int:
    return int(os.environ.get("DB_POOL_MIN", "2"))


def get_db_pool_max() -> int:
    return int(os.environ.get("DB_POOL_MAX", "10"))


# Queue names
CONSUME_QUEUE = "q.alert.push"
PUBLISH_QUEUE = "q.push.deliver"
PUBLISH_EXCHANGE = "push.deliver"
```

- [ ] **Step 2: Commit**

```bash
git add services/shield/src/shield_worker/config.py
git commit -m "feat(shield): add environment-based configuration"
```

---

## Task 5: Redis Deduplication

**Files:**

- Create: `services/shield/src/shield_worker/dedup.py`
- Create: `services/shield/tests/test_dedup.py`

- [ ] **Step 1: Write the failing tests**

Create `services/shield/tests/test_dedup.py`:

```python
# SPDX-License-Identifier: AGPL-3.0-only
"""Tests for Shield deduplication logic."""
from __future__ import annotations

from unittest.mock import AsyncMock

import pytest


@pytest.fixture
def redis_client():
    """Mock Redis client."""
    r = AsyncMock()
    r.get = AsyncMock(return_value=None)
    r.setex = AsyncMock()
    return r


async def test_is_duplicate_returns_false_for_new_alert(redis_client):
    from shield_worker.dedup import ShieldDedup

    dedup = ShieldDedup(redis_client, window_seconds=900)
    result = await dedup.is_duplicate(
        user_id="user-1",
        alert_type="shield_bot_follower",
        entity_id="entity-1",
    )
    assert result is False


async def test_is_duplicate_sets_redis_key_on_new_alert(redis_client):
    from shield_worker.dedup import ShieldDedup

    dedup = ShieldDedup(redis_client, window_seconds=900)
    await dedup.is_duplicate(
        user_id="user-1",
        alert_type="shield_bot_follower",
        entity_id="entity-1",
    )
    redis_client.setex.assert_called_once()
    call_args = redis_client.setex.call_args
    key = call_args[0][0]
    ttl = call_args[0][1]
    assert key == "shield:dedup:user-1:shield_bot_follower:entity-1"
    assert ttl == 900


async def test_is_duplicate_returns_true_for_existing_key(redis_client):
    from shield_worker.dedup import ShieldDedup

    redis_client.get.return_value = "1"
    dedup = ShieldDedup(redis_client, window_seconds=900)
    result = await dedup.is_duplicate(
        user_id="user-1",
        alert_type="shield_bot_follower",
        entity_id="entity-1",
    )
    assert result is True


async def test_is_duplicate_does_not_set_key_when_already_exists(redis_client):
    from shield_worker.dedup import ShieldDedup

    redis_client.get.return_value = "1"
    dedup = ShieldDedup(redis_client, window_seconds=900)
    await dedup.is_duplicate(
        user_id="user-1",
        alert_type="shield_bot_follower",
        entity_id="entity-1",
    )
    redis_client.setex.assert_not_called()


async def test_dedup_key_format_is_deterministic(redis_client):
    from shield_worker.dedup import ShieldDedup

    dedup = ShieldDedup(redis_client, window_seconds=900)
    key = dedup._build_key("user-abc", "shield_campaign_exposure", "entity-xyz")
    assert key == "shield:dedup:user-abc:shield_campaign_exposure:entity-xyz"


async def test_custom_window_is_used(redis_client):
    from shield_worker.dedup import ShieldDedup

    dedup = ShieldDedup(redis_client, window_seconds=60)
    await dedup.is_duplicate("u", "t", "e")
    call_args = redis_client.setex.call_args
    assert call_args[0][1] == 60
```

- [ ] **Step 2: Run the tests — expect failures**

Run:

```bash
cd services/shield && python -m pytest tests/test_dedup.py -v
```

Expected: `ModuleNotFoundError`.

- [ ] **Step 3: Implement dedup.py**

Create `services/shield/src/shield_worker/dedup.py`:

```python
# SPDX-License-Identifier: AGPL-3.0-only
"""Redis-based deduplication for Shield alerts.

Prevents the same (user_id, alert_type, entity_id) combination from
generating a push notification more than once within a configurable
time window (default: 15 minutes).
"""
from __future__ import annotations

import redis.asyncio as redis
import structlog

log = structlog.get_logger()

KEY_PREFIX = "shield:dedup"


class ShieldDedup:
    """Deduplication gate backed by Redis TTL keys."""

    def __init__(self, redis_client: redis.Redis, window_seconds: int = 900) -> None:
        self._redis = redis_client
        self._window = window_seconds

    def _build_key(self, user_id: str, alert_type: str, entity_id: str) -> str:
        """Build a deterministic Redis key for the dedup tuple."""
        return f"{KEY_PREFIX}:{user_id}:{alert_type}:{entity_id}"

    async def is_duplicate(
        self, user_id: str, alert_type: str, entity_id: str
    ) -> bool:
        """Check if this alert was already sent within the dedup window.

        If not a duplicate, atomically sets the key with TTL so subsequent
        calls within the window return True.

        Returns True if this is a duplicate (should be suppressed).
        """
        key = self._build_key(user_id, alert_type, entity_id)

        existing = await self._redis.get(key)
        if existing is not None:
            log.debug("dedup.suppressed", user_id=user_id, alert_type=alert_type, entity_id=entity_id)
            return True

        await self._redis.setex(key, self._window, "1")
        return False
```

- [ ] **Step 4: Run the tests — expect all green**

Run:

```bash
cd services/shield && python -m pytest tests/test_dedup.py -v
```

Expected: All 6 tests pass.

- [ ] **Step 5: Commit**

```bash
git add services/shield/src/shield_worker/dedup.py services/shield/tests/test_dedup.py
git commit -m "feat(shield): add Redis-based alert deduplication with 15-min TTL window"
```

---

## Task 6: Graph Matcher

**Files:**

- Create: `services/shield/src/shield_worker/matcher.py`
- Create: `services/shield/tests/test_matcher.py`

- [ ] **Step 1: Write the failing tests**

Create `services/shield/tests/test_matcher.py`:

```python
# SPDX-License-Identifier: AGPL-3.0-only
"""Tests for Shield graph matching logic."""
from __future__ import annotations

import json
from unittest.mock import AsyncMock, MagicMock

import pytest

from shield_worker.models import IncomingAlert


# ── Fixtures ─────────────────────────────────────────────────────────────────


@pytest.fixture
def mock_pool():
    """Create a mock asyncpg pool with context-managed connection."""
    pool = MagicMock()
    conn = AsyncMock()
    ctx = AsyncMock()
    ctx.__aenter__ = AsyncMock(return_value=conn)
    ctx.__aexit__ = AsyncMock(return_value=False)
    pool.acquire.return_value = ctx
    return pool, conn


def _make_record(**kwargs):
    """Create a dict that behaves like an asyncpg Record."""
    return kwargs


# ── score_update matching ────────────────────────────────────────────────────


async def test_match_score_update_finds_users(mock_pool):
    from shield_worker.matcher import ShieldMatcher

    pool, conn = mock_pool
    matcher = ShieldMatcher(pool)

    alert = IncomingAlert(
        alert_type="score_update",
        entity_type="account",
        entity_id="hashed_author_abc",
        severity="high",
        title="Account flagged",
        body="Automation score 0.91",
        scores={"automation": 0.91, "coordination": 0.45},
    )

    # Simulate: two users have this entity in their graph
    conn.fetch.return_value = [
        _make_record(user_id="user-1", relationship="follows"),
        _make_record(user_id="user-2", relationship="followed_by"),
    ]

    matches = await matcher.match(alert)

    assert len(matches) == 2
    assert matches[0].user_id == "user-1"
    assert matches[0].relationship == "follows"
    assert matches[1].user_id == "user-2"
    assert matches[1].relationship == "followed_by"


async def test_match_score_update_no_users(mock_pool):
    from shield_worker.matcher import ShieldMatcher

    pool, conn = mock_pool
    matcher = ShieldMatcher(pool)

    alert = IncomingAlert(
        alert_type="score_update",
        entity_type="account",
        entity_id="unknown_entity",
        severity="medium",
        title="Account flagged",
        body="Some description",
        scores={"automation": 0.6},
    )

    conn.fetch.return_value = []
    matches = await matcher.match(alert)
    assert matches == []


# ── campaign_detected matching ───────────────────────────────────────────────


async def test_match_campaign_finds_exposed_users(mock_pool):
    from shield_worker.matcher import ShieldMatcher

    pool, conn = mock_pool
    matcher = ShieldMatcher(pool)

    alert = IncomingAlert(
        alert_type="campaign_detected",
        entity_type="campaign",
        entity_id="campaign-uuid-1",
        severity="high",
        title="Campaign detected",
        body="5 coordinated accounts",
        scores={"confidence": 0.82},
        campaign={
            "campaign_id": "campaign-uuid-1",
            "member_count": 5,
            "signal_count": 12,
        },
    )

    # First call: fetch campaign member IDs from cd_campaigns
    # Second call: cross-reference members against user_graph
    conn.fetchval.return_value = ["member_a", "member_b", "member_c"]
    conn.fetch.return_value = [
        _make_record(user_id="user-1", target_author_id="member_a", relationship="follows"),
        _make_record(user_id="user-1", target_author_id="member_c", relationship="follows"),
        _make_record(user_id="user-3", target_author_id="member_b", relationship="interaction"),
    ]

    matches = await matcher.match(alert)

    # user-1 has 2 members in graph — should be aggregated into 1 match with count
    # user-3 has 1 member in graph
    assert len(matches) == 2

    user1_match = next(m for m in matches if m.user_id == "user-1")
    assert user1_match.campaign_member_count == 2

    user3_match = next(m for m in matches if m.user_id == "user-3")
    assert user3_match.campaign_member_count == 1


async def test_match_campaign_no_members_found(mock_pool):
    from shield_worker.matcher import ShieldMatcher

    pool, conn = mock_pool
    matcher = ShieldMatcher(pool)

    alert = IncomingAlert(
        alert_type="campaign_detected",
        entity_type="campaign",
        entity_id="campaign-uuid-2",
        severity="high",
        title="Campaign detected",
        body="3 accounts",
        scores={"confidence": 0.7},
        campaign={
            "campaign_id": "campaign-uuid-2",
            "member_count": 3,
            "signal_count": 8,
        },
    )

    conn.fetchval.return_value = None  # No members found
    matches = await matcher.match(alert)
    assert matches == []


# ── Alert type classification ────────────────────────────────────────────────


async def test_classify_score_update_follows_as_bot_follower(mock_pool):
    from shield_worker.matcher import ShieldMatcher

    pool, conn = mock_pool
    matcher = ShieldMatcher(pool)

    alert = IncomingAlert(
        alert_type="score_update",
        entity_type="account",
        entity_id="hashed_author",
        severity="high",
        title="Account flagged",
        body="Automation score 0.91",
        scores={"automation": 0.91},
    )

    conn.fetch.return_value = [
        _make_record(user_id="user-1", relationship="follows"),
    ]

    matches = await matcher.match(alert)
    assert matches[0].shield_alert_type == "shield_bot_follower"


async def test_classify_score_update_followed_by_as_new_threat(mock_pool):
    from shield_worker.matcher import ShieldMatcher

    pool, conn = mock_pool
    matcher = ShieldMatcher(pool)

    alert = IncomingAlert(
        alert_type="score_update",
        entity_type="account",
        entity_id="hashed_author",
        severity="high",
        title="Account flagged",
        body="Coordination score 0.85",
        scores={"coordination": 0.85},
    )

    conn.fetch.return_value = [
        _make_record(user_id="user-1", relationship="followed_by"),
    ]

    matches = await matcher.match(alert)
    assert matches[0].shield_alert_type == "shield_new_threat_follower"


async def test_classify_score_update_interaction_as_suspicious(mock_pool):
    from shield_worker.matcher import ShieldMatcher

    pool, conn = mock_pool
    matcher = ShieldMatcher(pool)

    alert = IncomingAlert(
        alert_type="score_update",
        entity_type="account",
        entity_id="hashed_author",
        severity="medium",
        title="Account flagged",
        body="Some flag",
        scores={"automation": 0.6},
    )

    conn.fetch.return_value = [
        _make_record(user_id="user-1", relationship="interaction"),
    ]

    matches = await matcher.match(alert)
    assert matches[0].shield_alert_type == "shield_suspicious_interaction"


async def test_classify_campaign_as_campaign_exposure(mock_pool):
    from shield_worker.matcher import ShieldMatcher

    pool, conn = mock_pool
    matcher = ShieldMatcher(pool)

    alert = IncomingAlert(
        alert_type="campaign_detected",
        entity_type="campaign",
        entity_id="campaign-uuid-1",
        severity="high",
        title="Campaign detected",
        body="Coordinated accounts",
        scores={"confidence": 0.8},
        campaign={
            "campaign_id": "campaign-uuid-1",
            "member_count": 5,
            "signal_count": 10,
        },
    )

    conn.fetchval.return_value = ["member_a"]
    conn.fetch.return_value = [
        _make_record(user_id="user-1", target_author_id="member_a", relationship="follows"),
    ]

    matches = await matcher.match(alert)
    assert matches[0].shield_alert_type == "shield_campaign_exposure"


# ── Unknown alert type handling ──────────────────────────────────────────────


async def test_unknown_alert_type_returns_empty(mock_pool):
    from shield_worker.matcher import ShieldMatcher

    pool, conn = mock_pool
    matcher = ShieldMatcher(pool)

    alert = IncomingAlert(
        alert_type="some_future_alert_type",
        entity_type="unknown",
        entity_id="some-id",
        severity="low",
        title="Unknown",
        body="Unknown alert type",
        scores={},
    )

    matches = await matcher.match(alert)
    assert matches == []
```

- [ ] **Step 2: Run the tests — expect failures**

Run:

```bash
cd services/shield && python -m pytest tests/test_matcher.py -v
```

Expected: `ModuleNotFoundError`.

- [ ] **Step 3: Implement matcher.py**

Create `services/shield/src/shield_worker/matcher.py`:

```python
# SPDX-License-Identifier: AGPL-3.0-only
"""Shield graph matching — resolves which users are affected by an alert.

For score_update alerts: looks up entity_id in user_graph.target_author_id.
For campaign_detected alerts: fetches campaign member IDs from cd_campaigns,
then cross-references against user_graph. Aggregates per-user when multiple
campaign members appear in the same user's graph.
"""
from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass, field
from typing import Optional

import asyncpg
import structlog

from .models import IncomingAlert

log = structlog.get_logger()

# ── SQL Queries ──────────────────────────────────────────────────────────────

# Reverse lookup: which users have this entity in their graph?
USERS_BY_TARGET_SQL = """
SELECT user_id, relationship
FROM user_graph
WHERE target_author_id = $1
"""

# Fetch campaign member IDs from the cd_campaigns table
CAMPAIGN_MEMBERS_SQL = """
SELECT member_account_ids
FROM cd_campaigns
WHERE id = $1::uuid
"""

# Cross-reference: which users have any of these members in their graph?
USERS_BY_TARGETS_SQL = """
SELECT user_id, target_author_id, relationship
FROM user_graph
WHERE target_author_id = ANY($1)
"""


# ── Match Result ─────────────────────────────────────────────────────────────

@dataclass
class MatchResult:
    """A single user matched by an alert."""

    user_id: str
    relationship: str
    shield_alert_type: str
    campaign_member_count: int = 0
    matched_entity_ids: list[str] = field(default_factory=list)


# ── Relationship → Shield alert type mapping ─────────────────────────────────

_SCORE_UPDATE_RELATIONSHIP_MAP = {
    "follows": "shield_bot_follower",
    "followed_by": "shield_new_threat_follower",
    "interaction": "shield_suspicious_interaction",
}


class ShieldMatcher:
    """Matches incoming alerts against user social graphs."""

    def __init__(self, pool: asyncpg.Pool) -> None:
        self._pool = pool

    async def match(self, alert: IncomingAlert) -> list[MatchResult]:
        """Route to the appropriate matching strategy based on alert_type."""
        if alert.alert_type == "score_update":
            return await self._match_score_update(alert)
        elif alert.alert_type == "campaign_detected":
            return await self._match_campaign(alert)
        else:
            log.debug("matcher.unknown_alert_type", alert_type=alert.alert_type)
            return []

    async def _match_score_update(self, alert: IncomingAlert) -> list[MatchResult]:
        """Match a score_update alert against user_graph by target_author_id."""
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(USERS_BY_TARGET_SQL, alert.entity_id)

        results = []
        for row in rows:
            relationship = row["relationship"]
            shield_type = _SCORE_UPDATE_RELATIONSHIP_MAP.get(
                relationship, "shield_suspicious_interaction"
            )
            results.append(MatchResult(
                user_id=row["user_id"],
                relationship=relationship,
                shield_alert_type=shield_type,
            ))

        log.info(
            "matcher.score_update",
            entity_id=alert.entity_id,
            matched_users=len(results),
        )
        return results

    async def _match_campaign(self, alert: IncomingAlert) -> list[MatchResult]:
        """Match a campaign_detected alert by cross-referencing campaign members."""
        campaign_id = alert.entity_id
        if alert.campaign and "campaign_id" in alert.campaign:
            campaign_id = alert.campaign["campaign_id"]

        async with self._pool.acquire() as conn:
            member_ids = await conn.fetchval(CAMPAIGN_MEMBERS_SQL, campaign_id)

        if not member_ids:
            log.info("matcher.campaign_no_members", campaign_id=campaign_id)
            return []

        async with self._pool.acquire() as conn:
            rows = await conn.fetch(USERS_BY_TARGETS_SQL, member_ids)

        if not rows:
            log.info("matcher.campaign_no_graph_matches", campaign_id=campaign_id)
            return []

        # Aggregate: group by user_id — count how many campaign members are in each user's graph
        user_matches: dict[str, list[dict]] = defaultdict(list)
        for row in rows:
            user_matches[row["user_id"]].append({
                "target_author_id": row["target_author_id"],
                "relationship": row["relationship"],
            })

        results = []
        for user_id, entries in user_matches.items():
            # Use the first relationship for the match; all entries are campaign exposure
            primary_relationship = entries[0]["relationship"]
            results.append(MatchResult(
                user_id=user_id,
                relationship=primary_relationship,
                shield_alert_type="shield_campaign_exposure",
                campaign_member_count=len(entries),
                matched_entity_ids=[e["target_author_id"] for e in entries],
            ))

        log.info(
            "matcher.campaign",
            campaign_id=campaign_id,
            total_members=len(member_ids),
            matched_users=len(results),
        )
        return results
```

- [ ] **Step 4: Run the tests — expect all green**

Run:

```bash
cd services/shield && python -m pytest tests/test_matcher.py -v
```

Expected: All 9 tests pass.

- [ ] **Step 5: Commit**

```bash
git add services/shield/src/shield_worker/matcher.py services/shield/tests/test_matcher.py
git commit -m "feat(shield): add graph matcher — score_update and campaign_detected strategies"
```

---

## Task 7: Worker (Consumer + Publisher)

**Files:**

- Create: `services/shield/src/shield_worker/worker.py`
- Create: `services/shield/src/shield_worker/__main__.py`
- Create: `services/shield/tests/test_worker.py`

- [ ] **Step 1: Write the failing tests**

Create `services/shield/tests/test_worker.py`:

```python
# SPDX-License-Identifier: AGPL-3.0-only
"""Tests for the Shield worker — end-to-end message flow."""
from __future__ import annotations

import json
from unittest.mock import AsyncMock, MagicMock, patch, call
from datetime import datetime, timezone

import pytest

from shield_worker.models import IncomingAlert, ShieldPushMessage, Severity
from shield_worker.matcher import MatchResult


# ── Fixtures ─────────────────────────────────────────────────────────────────


@pytest.fixture
def mock_deps():
    """Create all mocked dependencies for ShieldWorker."""
    pool = MagicMock()
    conn = AsyncMock()
    ctx = AsyncMock()
    ctx.__aenter__ = AsyncMock(return_value=conn)
    ctx.__aexit__ = AsyncMock(return_value=False)
    pool.acquire.return_value = ctx

    redis_client = AsyncMock()
    redis_client.get = AsyncMock(return_value=None)
    redis_client.setex = AsyncMock()

    exchange = AsyncMock()
    exchange.publish = AsyncMock()

    return pool, conn, redis_client, exchange


# ── Message processing ───────────────────────────────────────────────────────


async def test_process_score_update_publishes_push_messages(mock_deps):
    from shield_worker.worker import ShieldWorker

    pool, conn, redis_client, exchange = mock_deps

    worker = ShieldWorker.__new__(ShieldWorker)
    worker._pool = pool
    worker._redis = redis_client
    worker._publish_exchange = exchange
    worker._init_components()

    # Mock matcher to return one match
    worker._matcher.match = AsyncMock(return_value=[
        MatchResult(
            user_id="user-1",
            relationship="follows",
            shield_alert_type="shield_bot_follower",
        ),
    ])

    # Mock user preferences — user has web_push enabled, severity floor medium
    conn.fetch.return_value = [
        {
            "user_id": "user-1",
            "categories": {},
            "severity_floor": "medium",
            "channel": "web_push",
        }
    ]

    alert = IncomingAlert(
        alert_type="score_update",
        entity_type="account",
        entity_id="hashed_author",
        severity="high",
        title="Account flagged",
        body="Automation score 0.91",
        scores={"automation": 0.91, "coordination": 0.45},
    )

    await worker._process_alert(alert)

    # Verify publish was called
    exchange.publish.assert_called_once()
    published_body = json.loads(exchange.publish.call_args[0][0].body.decode())
    assert published_body["user_id"] == "user-1"
    assert published_body["alert_type"] == "shield_bot_follower"
    assert published_body["severity"] == "high"


async def test_duplicate_alert_is_suppressed(mock_deps):
    from shield_worker.worker import ShieldWorker

    pool, conn, redis_client, exchange = mock_deps

    worker = ShieldWorker.__new__(ShieldWorker)
    worker._pool = pool
    worker._redis = redis_client
    worker._publish_exchange = exchange
    worker._init_components()

    worker._matcher.match = AsyncMock(return_value=[
        MatchResult(
            user_id="user-1",
            relationship="follows",
            shield_alert_type="shield_bot_follower",
        ),
    ])

    # Dedup returns True — this alert was already sent
    redis_client.get.return_value = "1"

    alert = IncomingAlert(
        alert_type="score_update",
        entity_type="account",
        entity_id="hashed_author",
        severity="high",
        title="Account flagged",
        body="Automation score 0.91",
        scores={"automation": 0.91},
    )

    await worker._process_alert(alert)
    exchange.publish.assert_not_called()


async def test_severity_below_user_threshold_is_filtered(mock_deps):
    from shield_worker.worker import ShieldWorker

    pool, conn, redis_client, exchange = mock_deps

    worker = ShieldWorker.__new__(ShieldWorker)
    worker._pool = pool
    worker._redis = redis_client
    worker._publish_exchange = exchange
    worker._init_components()

    worker._matcher.match = AsyncMock(return_value=[
        MatchResult(
            user_id="user-1",
            relationship="interaction",
            shield_alert_type="shield_suspicious_interaction",
        ),
    ])

    # User has severity floor set to "high" — medium alerts should be filtered
    conn.fetch.return_value = [
        {
            "user_id": "user-1",
            "categories": {},
            "severity_floor": "high",
            "channel": "web_push",
        }
    ]

    alert = IncomingAlert(
        alert_type="score_update",
        entity_type="account",
        entity_id="hashed_author",
        severity="medium",
        title="Account flagged",
        body="Low severity",
        scores={"automation": 0.5},
    )

    await worker._process_alert(alert)
    exchange.publish.assert_not_called()


async def test_user_disabled_category_is_filtered(mock_deps):
    from shield_worker.worker import ShieldWorker

    pool, conn, redis_client, exchange = mock_deps

    worker = ShieldWorker.__new__(ShieldWorker)
    worker._pool = pool
    worker._redis = redis_client
    worker._publish_exchange = exchange
    worker._init_components()

    worker._matcher.match = AsyncMock(return_value=[
        MatchResult(
            user_id="user-1",
            relationship="follows",
            shield_alert_type="shield_bot_follower",
        ),
    ])

    # User has shield_bot_follower explicitly disabled
    conn.fetch.return_value = [
        {
            "user_id": "user-1",
            "categories": {"shield_bot_follower": {"enabled": False}},
            "severity_floor": "low",
            "channel": "web_push",
        }
    ]

    alert = IncomingAlert(
        alert_type="score_update",
        entity_type="account",
        entity_id="hashed_author",
        severity="high",
        title="Account flagged",
        body="Automation score 0.91",
        scores={"automation": 0.91},
    )

    await worker._process_alert(alert)
    exchange.publish.assert_not_called()


async def test_campaign_exposure_aggregates_member_count_in_body(mock_deps):
    from shield_worker.worker import ShieldWorker

    pool, conn, redis_client, exchange = mock_deps

    worker = ShieldWorker.__new__(ShieldWorker)
    worker._pool = pool
    worker._redis = redis_client
    worker._publish_exchange = exchange
    worker._init_components()

    worker._matcher.match = AsyncMock(return_value=[
        MatchResult(
            user_id="user-1",
            relationship="follows",
            shield_alert_type="shield_campaign_exposure",
            campaign_member_count=3,
            matched_entity_ids=["m1", "m2", "m3"],
        ),
    ])

    conn.fetch.return_value = [
        {
            "user_id": "user-1",
            "categories": {},
            "severity_floor": "low",
            "channel": "web_push",
        }
    ]

    alert = IncomingAlert(
        alert_type="campaign_detected",
        entity_type="campaign",
        entity_id="campaign-uuid",
        severity="high",
        title="Campaign detected",
        body="5 coordinated accounts",
        scores={"confidence": 0.82},
        campaign={
            "campaign_id": "campaign-uuid",
            "member_count": 5,
            "signal_count": 12,
        },
    )

    await worker._process_alert(alert)

    exchange.publish.assert_called_once()
    published_body = json.loads(exchange.publish.call_args[0][0].body.decode())
    assert "3" in published_body["body"]  # "3 accounts you follow are part of..."
    assert published_body["alert_type"] == "shield_campaign_exposure"
    assert published_body["metadata"]["campaign_id"] == "campaign-uuid"


async def test_no_subscriptions_means_no_publish(mock_deps):
    from shield_worker.worker import ShieldWorker

    pool, conn, redis_client, exchange = mock_deps

    worker = ShieldWorker.__new__(ShieldWorker)
    worker._pool = pool
    worker._redis = redis_client
    worker._publish_exchange = exchange
    worker._init_components()

    worker._matcher.match = AsyncMock(return_value=[
        MatchResult(
            user_id="user-1",
            relationship="follows",
            shield_alert_type="shield_bot_follower",
        ),
    ])

    # No subscriptions found for this user
    conn.fetch.return_value = []

    alert = IncomingAlert(
        alert_type="score_update",
        entity_type="account",
        entity_id="hashed_author",
        severity="high",
        title="Account flagged",
        body="Automation score 0.91",
        scores={"automation": 0.91},
    )

    await worker._process_alert(alert)
    exchange.publish.assert_not_called()
```

- [ ] **Step 2: Run the tests — expect failures**

Run:

```bash
cd services/shield && python -m pytest tests/test_worker.py -v
```

Expected: `ModuleNotFoundError`.

- [ ] **Step 3: Implement worker.py**

Create `services/shield/src/shield_worker/worker.py`:

```python
# SPDX-License-Identifier: AGPL-3.0-only
"""ShieldWorker — consumes alerts, matches against user graphs, publishes push messages.

Flow per message:
1. Parse IncomingAlert from q.alert.push
2. Matcher: which users have this entity in their graph?
3. For each matched user:
   a. Check dedup: same (user_id, alert_type, entity_id) in last 15 min?
   b. Fetch user notification preferences from user_subscriptions
   c. Check severity threshold + category toggle
   d. Build ShieldPushMessage and publish to q.push.deliver
"""
from __future__ import annotations

import asyncio
import json
import signal
from typing import Optional

import aio_pika
import asyncpg
import redis.asyncio as aioredis
import structlog

from .config import (
    get_database_url,
    get_rabbitmq_url,
    get_redis_url,
    get_prefetch_count,
    get_dedup_window_seconds,
    get_db_pool_min,
    get_db_pool_max,
    CONSUME_QUEUE,
    PUBLISH_EXCHANGE,
)
from .dedup import ShieldDedup
from .matcher import MatchResult, ShieldMatcher
from .models import (
    ALERT_TYPE_MIN_SEVERITY,
    IncomingAlert,
    Severity,
    ShieldAlertType,
    ShieldPushMessage,
)

log = structlog.get_logger()

# ── SQL ──────────────────────────────────────────────────────────────────────

USER_SUBSCRIPTIONS_SQL = """
SELECT user_id, categories, severity_floor, channel
FROM user_subscriptions
WHERE user_id = ANY($1)
"""

# ── Message templates ────────────────────────────────────────────────────────

_TEMPLATES = {
    "shield_bot_follower": {
        "title": "Suspicious account in your network",
        "body": "An account you {relationship} was flagged as coordinated (score: {score:.2f})",
    },
    "shield_campaign_exposure": {
        "title": "Campaign exposure detected",
        "body": "{count} accounts you follow are part of a detected campaign",
    },
    "shield_suspicious_interaction": {
        "title": "Flagged interaction detected",
        "body": "An account you interacted with was flagged (score: {score:.2f})",
    },
    "shield_new_threat_follower": {
        "title": "Suspicious new follower",
        "body": "A suspicious account just followed you (score: {score:.2f})",
    },
    "shield_graph_scan_complete": {
        "title": "Graph scan complete",
        "body": "Your social graph scan has completed",
    },
}

_RELATIONSHIP_VERBS = {
    "follows": "follow",
    "followed_by": "are followed by",
    "interaction": "interacted with",
}


class ShieldWorker:
    """Main Shield worker — RabbitMQ consumer that matches alerts to user graphs."""

    def __init__(self) -> None:
        self._pool: Optional[asyncpg.Pool] = None
        self._connection: Optional[aio_pika.abc.AbstractRobustConnection] = None
        self._channel: Optional[aio_pika.abc.AbstractChannel] = None
        self._publish_channel: Optional[aio_pika.abc.AbstractChannel] = None
        self._publish_exchange: Optional[aio_pika.abc.AbstractExchange] = None
        self._redis: Optional[aioredis.Redis] = None
        self._shutdown_event = asyncio.Event()
        self._matcher: Optional[ShieldMatcher] = None
        self._dedup: Optional[ShieldDedup] = None

    def _init_components(self) -> None:
        """Initialize matcher and dedup after pool/redis are set."""
        self._matcher = ShieldMatcher(self._pool)
        self._dedup = ShieldDedup(self._redis, window_seconds=get_dedup_window_seconds())

    # ── Lifecycle ────────────────────────────────────────────────────────────

    async def start(self) -> None:
        structlog.configure(
            processors=[
                structlog.contextvars.merge_contextvars,
                structlog.processors.add_log_level,
                structlog.processors.TimeStamper(fmt="iso"),
                structlog.dev.ConsoleRenderer(),
            ],
            wrapper_class=structlog.make_filtering_bound_logger(0),
        )

        loop = asyncio.get_running_loop()
        for sig in (signal.SIGTERM, signal.SIGINT):
            loop.add_signal_handler(sig, self._shutdown_event.set)

        log.info("shield_worker_starting")

        self._pool = await asyncpg.create_pool(
            get_database_url(),
            min_size=get_db_pool_min(),
            max_size=get_db_pool_max(),
        )

        self._redis = aioredis.from_url(get_redis_url(), decode_responses=True)

        self._connection = await aio_pika.connect_robust(get_rabbitmq_url())

        # Consumer channel
        self._channel = await self._connection.channel()
        await self._channel.set_qos(prefetch_count=get_prefetch_count())
        queue = await self._channel.declare_queue(CONSUME_QUEUE, durable=True, passive=True)
        await queue.consume(self._on_message)

        # Publisher channel
        self._publish_channel = await self._connection.channel()
        self._publish_exchange = await self._publish_channel.declare_exchange(
            PUBLISH_EXCHANGE, aio_pika.ExchangeType.FANOUT, durable=True,
        )

        self._init_components()

        log.info("shield_worker_ready", consume_queue=CONSUME_QUEUE)
        await self._shutdown_event.wait()
        await self._shutdown()

    async def _shutdown(self) -> None:
        log.info("shield_worker_shutting_down")

        if self._redis:
            await self._redis.aclose()
        if self._connection and not self._connection.is_closed:
            await self._connection.close()
        if self._pool:
            await self._pool.close()

        log.info("shield_worker_shutdown_complete")

    # ── Message handling ─────────────────────────────────────────────────────

    async def _on_message(self, message: aio_pika.IncomingMessage) -> None:
        async with message.process(requeue=True):
            try:
                alert = IncomingAlert.model_validate_json(message.body)
            except Exception:
                log.warning("shield.invalid_message", body=message.body[:200])
                return

            try:
                await self._process_alert(alert)
            except Exception:
                log.exception(
                    "shield.processing_failed",
                    alert_type=alert.alert_type,
                    entity_id=alert.entity_id,
                )

    async def _process_alert(self, alert: IncomingAlert) -> None:
        """Core processing pipeline: match → dedup → preference check → publish."""
        matches = await self._matcher.match(alert)

        if not matches:
            log.debug("shield.no_matches", alert_type=alert.alert_type, entity_id=alert.entity_id)
            return

        # Batch-fetch user subscriptions for all matched users
        user_ids = list({m.user_id for m in matches})
        subscriptions = await self._fetch_subscriptions(user_ids)

        if not subscriptions:
            log.debug("shield.no_subscriptions", user_count=len(user_ids))
            return

        # Build a lookup: user_id -> list of subscription records
        sub_by_user: dict[str, list[dict]] = {}
        for sub in subscriptions:
            uid = sub["user_id"]
            if uid not in sub_by_user:
                sub_by_user[uid] = []
            sub_by_user[uid].append(sub)

        for match in matches:
            if match.user_id not in sub_by_user:
                continue

            # Dedup check
            is_dup = await self._dedup.is_duplicate(
                user_id=match.user_id,
                alert_type=match.shield_alert_type,
                entity_id=alert.entity_id,
            )
            if is_dup:
                continue

            # Check preferences for each subscription the user has
            user_subs = sub_by_user[match.user_id]
            channels = self._filter_channels(
                user_subs, match.shield_alert_type, alert.severity,
            )

            if not channels:
                continue

            # Build and publish personalized message
            push_msg = self._build_push_message(alert, match, channels)
            await self._publish(push_msg)

    # ── Subscription + preference checking ───────────────────────────────────

    async def _fetch_subscriptions(self, user_ids: list[str]) -> list[dict]:
        """Fetch notification preferences for a batch of users."""
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(USER_SUBSCRIPTIONS_SQL, user_ids)
        return [dict(r) for r in rows]

    def _filter_channels(
        self,
        subscriptions: list[dict],
        shield_alert_type: str,
        alert_severity: str,
    ) -> list[str]:
        """Determine which channels to deliver on based on user preferences.

        Returns a list of channel names (e.g. ['web_push', 'extension']).
        Returns empty list if the alert should be suppressed.
        """
        try:
            severity = Severity(alert_severity)
        except ValueError:
            severity = Severity.MEDIUM

        channels = []
        for sub in subscriptions:
            # Check category toggle
            categories = sub.get("categories") or {}
            if isinstance(categories, str):
                import json as _json
                categories = _json.loads(categories)

            cat_prefs = categories.get(shield_alert_type, {})
            if isinstance(cat_prefs, dict) and cat_prefs.get("enabled") is False:
                continue

            # Check category-level min severity
            cat_min = cat_prefs.get("min_severity") if isinstance(cat_prefs, dict) else None
            if cat_min:
                try:
                    if not severity.meets_threshold(Severity(cat_min)):
                        continue
                except ValueError:
                    pass

            # Check global severity floor
            floor_str = sub.get("severity_floor", "medium")
            try:
                floor = Severity(floor_str)
            except ValueError:
                floor = Severity.MEDIUM

            if not severity.meets_threshold(floor):
                continue

            channel = sub.get("channel", "web_push")
            if channel not in channels:
                channels.append(channel)

        return channels

    # ── Message building ─────────────────────────────────────────────────────

    def _build_push_message(
        self,
        alert: IncomingAlert,
        match: MatchResult,
        channels: list[str],
    ) -> ShieldPushMessage:
        """Build a personalized ShieldPushMessage for a matched user."""
        template = _TEMPLATES.get(match.shield_alert_type, _TEMPLATES["shield_bot_follower"])

        # Compute the highest score from the alert for display
        top_score = max(alert.scores.values()) if alert.scores else 0.0

        # Format body based on alert type
        if match.shield_alert_type == "shield_campaign_exposure":
            body = template["body"].format(count=match.campaign_member_count)
        else:
            relationship_verb = _RELATIONSHIP_VERBS.get(match.relationship, "follow")
            body = template["body"].format(
                relationship=relationship_verb,
                score=top_score,
            )

        # Build metadata
        metadata: dict = {
            "scores": alert.scores,
            "relationship": match.relationship,
            "campaign_id": alert.campaign.get("campaign_id") if alert.campaign else None,
        }
        if match.campaign_member_count > 0:
            metadata["campaign_member_count"] = match.campaign_member_count
            metadata["matched_entity_ids"] = match.matched_entity_ids

        return ShieldPushMessage(
            user_id=match.user_id,
            alert_type=match.shield_alert_type,
            severity=alert.severity,
            title=template["title"],
            body=body,
            entity_id=alert.entity_id,
            entity_type=alert.entity_type,
            action_url=f"/accounts?id={alert.entity_id}",
            channels=channels,
            metadata=metadata,
        )

    # ── Publishing ───────────────────────────────────────────────────────────

    async def _publish(self, msg: ShieldPushMessage) -> None:
        """Publish a ShieldPushMessage to q.push.deliver."""
        await self._publish_exchange.publish(
            aio_pika.Message(
                body=msg.model_dump_json().encode(),
                content_type="application/json",
                delivery_mode=aio_pika.DeliveryMode.PERSISTENT,
            ),
            routing_key="",
        )
        log.info(
            "shield.published",
            user_id=msg.user_id,
            alert_type=msg.alert_type,
            severity=msg.severity,
            channels=msg.channels,
        )
```

- [ ] **Step 4: Implement **main**.py**

Create `services/shield/src/shield_worker/__main__.py`:

```python
# SPDX-License-Identifier: AGPL-3.0-only
"""Entry point: ``python -m shield_worker``."""
from __future__ import annotations

import asyncio

from .worker import ShieldWorker


def main() -> None:
    worker = ShieldWorker()
    asyncio.run(worker.start())


if __name__ == "__main__":
    main()
```

- [ ] **Step 5: Run the tests — expect all green**

Run:

```bash
cd services/shield && python -m pytest tests/test_worker.py -v
```

Expected: All 6 tests pass.

- [ ] **Step 6: Run the full test suite**

Run:

```bash
cd services/shield && python -m pytest tests/ -v
```

Expected: All tests across all test files pass (models: 7, dedup: 6, matcher: 9, worker: 6 = 28 total).

- [ ] **Step 7: Commit**

```bash
git add services/shield/src/shield_worker/worker.py services/shield/src/shield_worker/__main__.py services/shield/tests/test_worker.py
git commit -m "feat(shield): implement worker — alert matching, preference filtering, push publishing"
```

---

## Task 8: RabbitMQ Queue Declaration

**Files:**

- Modify: `infra/docker-compose/init/rabbitmq/definitions.json`
- Modify: `libs/queues/src/queues.ts`

- [ ] **Step 1: Add q.push.deliver to RabbitMQ definitions**

Add to the `queues` array in `infra/docker-compose/init/rabbitmq/definitions.json`:

```json
{
  "name": "q.push.deliver",
  "vhost": "dissipate",
  "durable": true,
  "auto_delete": false,
  "arguments": {
    "x-dead-letter-exchange": "dlx",
    "x-dead-letter-routing-key": "q.push.deliver.dlq"
  }
}
```

And the DLQ:

```json
{
  "name": "q.push.deliver.dlq",
  "vhost": "dissipate",
  "durable": true,
  "auto_delete": false,
  "arguments": {}
}
```

Add the `push.deliver` exchange to the `exchanges` array:

```json
{
  "name": "push.deliver",
  "vhost": "dissipate",
  "type": "fanout",
  "durable": true,
  "auto_delete": false,
  "internal": false,
  "arguments": {}
}
```

Add the binding from the exchange to the queue:

```json
{
  "source": "push.deliver",
  "vhost": "dissipate",
  "destination": "q.push.deliver",
  "destination_type": "queue",
  "routing_key": "",
  "arguments": {}
}
```

- [ ] **Step 2: Add to queues.ts**

Add to `libs/queues/src/queues.ts`:

```typescript
PUSH_DELIVER:      'q.push.deliver',
DLQ_PUSH_DELIVER:  'q.push.deliver.dlq',
```

- [ ] **Step 3: Commit**

```bash
git add infra/docker-compose/init/rabbitmq/definitions.json libs/queues/src/queues.ts
git commit -m "feat(infra): add q.push.deliver queue and push.deliver exchange for Shield"
```

---

## Task 9: Smoke Test — End-to-End Validation

- [ ] **Step 1: Start infrastructure**

Run:

```bash
docker compose -f docker-compose.dev.yml up -d postgres redis-ephemeral rabbitmq
```

Wait for all services to be healthy.

- [ ] **Step 2: Run the database migration**

Run:

```bash
docker compose -f docker-compose.dev.yml run --rm migrate
```

Expected: Migration completes, `user_graph` table is created.

- [ ] **Step 3: Build and start the Shield worker**

Run:

```bash
docker compose -f docker-compose.dev.yml up -d shield
```

Expected: Container starts, logs show `shield_worker_ready`.

- [ ] **Step 4: Verify queue binding**

Open RabbitMQ management UI at `http://localhost:15672` (dissipate_dev/dissipate_dev). Verify:

- `q.alert.push` has one consumer (the shield worker)
- `push.deliver` exchange exists
- `q.push.deliver` queue exists and is bound to `push.deliver`

- [ ] **Step 5: Publish a test alert and verify processing**

Run:

```bash
docker exec dissipate-rabbitmq rabbitmqadmin -u dissipate_dev -p dissipate_dev -V dissipate \
  publish exchange="alerts.trigger" routing_key="alert.score.update" \
  payload='{"alert_type":"score_update","entity_type":"account","entity_id":"test_entity","severity":"high","title":"Test alert","body":"Test","scores":{"automation":0.9}}'
```

Check shield worker logs:

```bash
docker logs dissipate-shield --tail 20
```

Expected: Log shows `shield.no_matches` (no users in user_graph yet) — confirms the full pipeline from consume through match is working.

- [ ] **Step 6: Insert test graph data and re-test**

```bash
psql "$DATABASE_URL" -c "
INSERT INTO user_graph (user_id, platform, target_author_id, relationship, source)
VALUES (
  (SELECT id FROM dashboard_users LIMIT 1),
  'x_twitter',
  'test_entity',
  'follows',
  'graph_sync'
);
"
```

Re-publish the same alert. Check logs for `shield.published` or `shield.no_subscriptions` (expected: no subscriptions since push infra tables may be empty, but the match should succeed).

- [ ] **Step 7: Commit any smoke-test fixes**

If any fixes were needed during smoke testing, commit them:

```bash
git add -A && git commit -m "fix(shield): address smoke test findings"
```

---

## Summary

| Task      | Description                                                           | Tests  |
| --------- | --------------------------------------------------------------------- | ------ |
| 1         | Project scaffolding (pyproject, Dockerfile, conftest, docker-compose) | —      |
| 2         | Database migration — `user_graph` table with 3 indexes                | —      |
| 3         | Pydantic models (IncomingAlert, ShieldPushMessage, enums)             | 7      |
| 4         | Configuration (env-based, queue names)                                | —      |
| 5         | Redis deduplication (15-min TTL window)                               | 6      |
| 6         | Graph matcher (score_update + campaign_detected strategies)           | 9      |
| 7         | Worker (consumer + preference check + publisher + entry point)        | 6      |
| 8         | RabbitMQ queue/exchange declarations                                  | —      |
| 9         | Smoke test — end-to-end validation                                    | —      |
| **Total** |                                                                       | **28** |
