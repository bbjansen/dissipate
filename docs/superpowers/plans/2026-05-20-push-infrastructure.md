# Push Notification Infrastructure Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the push notification delivery infrastructure for Dissipate's Shield system. This covers the Python worker that delivers Web Push and extension relay notifications, the database tables for subscriptions and delivery logs, the NestJS API endpoints for subscription management and notification preferences, the RabbitMQ queue setup, and the dashboard service worker that receives and displays browser push notifications.

**Architecture:** The push notification worker consumes messages from `q.push.deliver` (published by the Shield worker, which is out of scope for this plan). For Web Push delivery, it VAPID-signs payloads and POSTs to browser push endpoints. For extension delivery, it publishes to the `push.extension` routing key on the existing `alerts.trigger` exchange, which the WebSocket gateway relays to connected extension clients. The NestJS API provides subscription CRUD and notification preference management. The dashboard registers a service worker that subscribes to Web Push and handles incoming push events.

**Tech Stack:**

- Push worker: Python 3.11+, pywebpush 2.0.1, aio-pika 9.4.3, asyncpg 0.29.0, pydantic 2.11.4, structlog 24.4.0
- API: NestJS, TypeScript, Drizzle ORM
- Dashboard: Next.js, TypeScript, Service Worker API, Push API
- Infrastructure: RabbitMQ (quorum queues), PostgreSQL (TimescaleDB)

**Spec:** `docs/superpowers/specs/2026-05-20-shield-push-notifications-design.md`

---

## File Structure

```
services/push-notification/
├── src/
│   └── push_worker/
│       ├── __init__.py
│       ├── __main__.py         # Entry point: python -m push_worker
│       ├── config.py           # Environment-based configuration
│       ├── worker.py           # RabbitMQ consumer — orchestrates delivery
│       ├── web_push.py         # VAPID signing + HTTP POST to push endpoints
│       ├── extension_relay.py  # Publishes to WS gateway for extension delivery
│       ├── models.py           # Pydantic schemas for messages
│       └── db.py               # asyncpg pool + subscription/log queries
├── tests/
│   ├── __init__.py
│   ├── conftest.py
│   ├── test_web_push.py
│   ├── test_extension_relay.py
│   ├── test_worker.py
│   └── test_models.py
├── pyproject.toml
└── Dockerfile

infrastructure/database/schema/
├── user-subscriptions.schema.ts   # NEW
├── push-notification-log.schema.ts # NEW
└── index.ts                        # MODIFY — add exports

apps/api/src/app/modules/notifications/
├── notifications.module.ts
├── notifications.controller.ts
├── notifications.repository.ts
└── dto/
    ├── subscribe.dto.ts
    └── preferences.dto.ts

apps/dashboard/public/
└── push-sw.js                    # Service worker for Web Push

apps/dashboard/src/
└── lib/
    └── push-subscription.ts      # Push subscription registration logic

infra/docker-compose/init/rabbitmq/
└── definitions.json              # MODIFY — add q.push.deliver + DLQ

docker-compose.dev.yml            # MODIFY — add push-worker service
apps/api/src/app.module.ts        # MODIFY — import NotificationsModule
```

---

## Task 1: RabbitMQ Queue Setup

**Files:**

- Modify: `infra/docker-compose/init/rabbitmq/definitions.json`

- [ ] **Step 1: Add `q.push.deliver` queue and DLQ to definitions.json**

Add the following two queue entries to the `"queues"` array in `definitions.json`, after the existing `q.alert.push.dlq` entry:

```json
{
  "name": "q.push.deliver",
  "vhost": "dissipate",
  "durable": true,
  "auto_delete": false,
  "arguments": {
    "x-dead-letter-exchange": "dlx",
    "x-dead-letter-routing-key": "q.push.deliver.dlq",
    "x-message-ttl": 600000,
    "x-queue-type": "quorum"
  }
},
{
  "name": "q.push.deliver.dlq",
  "vhost": "dissipate",
  "durable": true,
  "auto_delete": false,
  "arguments": {}
}
```

Add the following DLQ binding to the `"bindings"` array:

```json
{
  "source": "dlx",
  "vhost": "dissipate",
  "destination": "q.push.deliver.dlq",
  "destination_type": "queue",
  "routing_key": "q.push.deliver.dlq",
  "arguments": {}
}
```

- [ ] **Step 2: Verify RabbitMQ picks up the new definitions**

```bash
docker compose -f docker-compose.dev.yml restart rabbitmq
sleep 10
curl -s -u dissipate_dev:dissipate_dev http://localhost:15672/api/queues/dissipate/q.push.deliver | jq '.name, .type'
```

Expected output:

```
"q.push.deliver"
"quorum"
```

- [ ] **Step 3: Commit**

```bash
git add infra/docker-compose/init/rabbitmq/definitions.json
git commit -m "infra(rabbitmq): add q.push.deliver quorum queue and DLQ"
```

---

## Task 2: Database Schema — `user_subscriptions` Table

**Files:**

- Create: `infrastructure/database/schema/user-subscriptions.schema.ts`
- Modify: `infrastructure/database/schema/index.ts`

- [ ] **Step 1: Create the Drizzle schema for `user_subscriptions`**

Create `infrastructure/database/schema/user-subscriptions.schema.ts`:

```typescript
import {
  pgTable,
  uuid,
  timestamp,
  text,
  boolean,
  integer,
  jsonb,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const userSubscriptions = pgTable(
  'user_subscriptions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    user_id: uuid('user_id').notNull(),
    endpoint: text('endpoint').notNull(),
    p256dh: text('p256dh').notNull(),
    auth: text('auth').notNull(),
    channel: text('channel').notNull().default('web_push'),
    categories: jsonb('categories')
      .notNull()
      .default(sql`'{}'::jsonb`),
    severity_floor: text('severity_floor').notNull().default('medium'),
    digest_enabled: boolean('digest_enabled').notNull().default(true),
    digest_interval: integer('digest_interval').notNull().default(300),
    created_at: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
    updated_at: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
    expires_at: timestamp('expires_at', { withTimezone: true }),
  },
  (table) => ({
    userIdIdx: index('idx_user_subscriptions_user_id').on(table.user_id),
    endpointIdx: uniqueIndex('idx_user_subscriptions_endpoint').on(table.endpoint),
    channelIdx: index('idx_user_subscriptions_channel').on(table.user_id, table.channel),
  })
);
```

- [ ] **Step 2: Export from schema barrel**

Add to `infrastructure/database/schema/index.ts`:

```typescript
export { userSubscriptions } from './user-subscriptions.schema';
```

- [ ] **Step 3: Run migration to verify schema**

```bash
cd /Users/bob.jansen/projects/dissipate
pnpm run db:generate
pnpm run db:migrate
```

Verify the table exists:

```bash
docker exec dissipate-postgres psql -U dissipate -d dissipate_dev -c "\d user_subscriptions"
```

Expected: table with all columns listed, `id` as uuid PK, indexes on `user_id`, `endpoint` (unique), `(user_id, channel)`.

- [ ] **Step 4: Commit**

```bash
git add infrastructure/database/schema/user-subscriptions.schema.ts infrastructure/database/schema/index.ts
git commit -m "feat(schema): add user_subscriptions table for push notification endpoints"
```

---

## Task 3: Database Schema — `push_notification_log` Table

**Files:**

- Create: `infrastructure/database/schema/push-notification-log.schema.ts`
- Modify: `infrastructure/database/schema/index.ts`

- [ ] **Step 1: Create the Drizzle schema for `push_notification_log`**

Create `infrastructure/database/schema/push-notification-log.schema.ts`:

```typescript
import { pgTable, uuid, timestamp, text, index } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const pushNotificationLog = pgTable(
  'push_notification_log',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    user_id: uuid('user_id').notNull(),
    alert_type: text('alert_type').notNull(),
    entity_id: text('entity_id'),
    severity: text('severity').notNull(),
    channel: text('channel').notNull(),
    status: text('status').notNull().default('pending'),
    delivered_at: timestamp('delivered_at', { withTimezone: true }),
    clicked_at: timestamp('clicked_at', { withTimezone: true }),
    created_at: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
  },
  (table) => ({
    userIdIdx: index('idx_push_log_user_id').on(table.user_id, table.created_at),
    statusIdx: index('idx_push_log_status').on(table.status),
    alertTypeIdx: index('idx_push_log_alert_type').on(table.alert_type, table.created_at),
  })
);
```

- [ ] **Step 2: Export from schema barrel**

Add to `infrastructure/database/schema/index.ts`:

```typescript
export { pushNotificationLog } from './push-notification-log.schema';
```

- [ ] **Step 3: Run migration**

```bash
cd /Users/bob.jansen/projects/dissipate
pnpm run db:generate
pnpm run db:migrate
```

Verify:

```bash
docker exec dissipate-postgres psql -U dissipate -d dissipate_dev -c "\d push_notification_log"
```

Expected: table with all columns, `id` as uuid PK, indexes on `(user_id, created_at)`, `status`, `(alert_type, created_at)`.

- [ ] **Step 4: Commit**

```bash
git add infrastructure/database/schema/push-notification-log.schema.ts infrastructure/database/schema/index.ts
git commit -m "feat(schema): add push_notification_log table for delivery tracking"
```

---

## Task 4: Push Worker — Project Scaffolding

**Files:**

- Create: `services/push-notification/pyproject.toml`
- Create: `services/push-notification/src/push_worker/__init__.py`
- Create: `services/push-notification/src/push_worker/__main__.py`
- Create: `services/push-notification/src/push_worker/config.py`
- Create: `services/push-notification/tests/__init__.py`
- Create: `services/push-notification/tests/conftest.py`
- Create: `services/push-notification/Dockerfile`

- [ ] **Step 1: Create pyproject.toml**

Create `services/push-notification/pyproject.toml`:

```toml
[build-system]
requires = ["setuptools==75.8.2", "wheel==0.45.1"]
build-backend = "setuptools.build_meta"

[project]
name = "push-worker"
version = "0.1.0"
requires-python = ">=3.11"
dependencies = [
    "aio-pika==9.4.3",
    "asyncpg==0.29.0",
    "pywebpush==2.0.1",
    "py-vapid==1.9.2",
    "pydantic==2.11.4",
    "structlog==24.4.0",
    "httpx==0.27.0",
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

- [ ] **Step 2: Create `__init__.py`**

Create `services/push-notification/src/push_worker/__init__.py`:

```python
# SPDX-License-Identifier: AGPL-3.0-only
"""Push Notification Worker — delivers Web Push and extension relay notifications."""
```

- [ ] **Step 3: Create `__main__.py`**

Create `services/push-notification/src/push_worker/__main__.py`:

```python
# SPDX-License-Identifier: AGPL-3.0-only
"""Entry point: ``python -m push_worker``."""
from __future__ import annotations

import asyncio

from .worker import PushWorker


def main() -> None:
    worker = PushWorker()
    asyncio.run(worker.start())


if __name__ == "__main__":
    main()
```

- [ ] **Step 4: Create `config.py`**

Create `services/push-notification/src/push_worker/config.py`:

```python
# SPDX-License-Identifier: AGPL-3.0-only
"""Environment-based configuration for the push notification worker."""
from __future__ import annotations

import os


def get_rabbitmq_url() -> str:
    return os.environ.get(
        "RABBITMQ_URL",
        "amqp://guest:guest@localhost:5672/dissipate",
    )


def get_database_url() -> str:
    return os.environ.get(
        "DATABASE_URL",
        "postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_dev",
    )


def get_prefetch_count() -> int:
    return int(os.environ.get("PREFETCH_COUNT", "10"))


def get_vapid_private_key() -> str:
    key = os.environ.get("VAPID_PRIVATE_KEY", "")
    if not key:
        raise RuntimeError("VAPID_PRIVATE_KEY environment variable is required")
    return key


def get_vapid_public_key() -> str:
    key = os.environ.get("VAPID_PUBLIC_KEY", "")
    if not key:
        raise RuntimeError("VAPID_PUBLIC_KEY environment variable is required")
    return key


def get_vapid_contact_email() -> str:
    return os.environ.get("VAPID_CONTACT_EMAIL", "mailto:bobjansen@pm.me")


def get_max_retry_attempts() -> int:
    return int(os.environ.get("PUSH_MAX_RETRIES", "3"))


def get_retry_base_delay_seconds() -> float:
    return float(os.environ.get("PUSH_RETRY_BASE_DELAY_S", "2.0"))
```

- [ ] **Step 5: Create test conftest.py**

Create `services/push-notification/tests/__init__.py`:

```python

```

Create `services/push-notification/tests/conftest.py`:

```python
# SPDX-License-Identifier: AGPL-3.0-only
"""Pytest configuration for push worker tests."""
from __future__ import annotations

import sys
from pathlib import Path

_PUSH_SRC = Path(__file__).resolve().parent.parent / "src"
_SERVICES_ROOT = Path(__file__).resolve().parent.parent.parent
_SERVICES_SHARED = _SERVICES_ROOT / "shared"

for p in (_PUSH_SRC, _SERVICES_ROOT, _SERVICES_SHARED):
    sp = str(p)
    if sp not in sys.path:
        sys.path.insert(0, sp)
```

- [ ] **Step 6: Create Dockerfile**

Create `services/push-notification/Dockerfile`:

```dockerfile
FROM python:3.11-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends gcc libpq-dev \
    && rm -rf /var/lib/apt/lists/*

COPY services/push-notification/pyproject.toml /app/worker/pyproject.toml
COPY services/push-notification/src /app/worker/src
RUN pip install --no-cache-dir /app/worker

COPY services/shared/dissipate_shared /app/lib/dissipate_shared
COPY services/worker-shared /app/lib/shared

ENV PYTHONPATH="/app/lib:/app/worker/src"
ENV PYTHONUNBUFFERED=1

CMD ["python", "-m", "push_worker"]
```

- [ ] **Step 7: Commit**

```bash
git add services/push-notification/
git commit -m "feat(push-worker): scaffold push notification worker service"
```

---

## Task 5: Push Worker — Pydantic Models

**Files:**

- Create: `services/push-notification/src/push_worker/models.py`
- Create: `services/push-notification/tests/test_models.py`

- [ ] **Step 1: Write failing test for models**

Create `services/push-notification/tests/test_models.py`:

```python
# SPDX-License-Identifier: AGPL-3.0-only
"""Tests for push worker Pydantic models."""
from __future__ import annotations

import json
from datetime import datetime, timezone

import pytest

from push_worker.models import PushDeliverMessage, DeliveryChannel, Severity


class TestPushDeliverMessage:
    """Validate the message schema consumed from q.push.deliver."""

    def test_valid_message_parses(self):
        raw = {
            "user_id": "550e8400-e29b-41d4-a716-446655440000",
            "alert_type": "shield_bot_follower",
            "severity": "high",
            "title": "Suspicious account in your network",
            "body": "An account you follow was flagged as coordinated (score: 0.82)",
            "entity_id": "abc123_hashed",
            "entity_type": "account",
            "action_url": "/accounts?id=abc123",
            "channels": ["web_push", "extension"],
            "metadata": {
                "scores": {"automation": 0.45, "coordination": 0.82},
                "relationship": "follows",
                "campaign_id": None,
            },
            "created_at": "2026-05-20T12:00:00Z",
        }
        msg = PushDeliverMessage.model_validate(raw)
        assert msg.user_id == "550e8400-e29b-41d4-a716-446655440000"
        assert msg.severity == Severity.HIGH
        assert DeliveryChannel.WEB_PUSH in msg.channels
        assert DeliveryChannel.EXTENSION in msg.channels
        assert msg.metadata["scores"]["coordination"] == 0.82

    def test_missing_required_field_raises(self):
        raw = {
            "alert_type": "shield_bot_follower",
            "severity": "high",
            "title": "Test",
            "body": "Test",
            "channels": ["web_push"],
        }
        with pytest.raises(Exception):
            PushDeliverMessage.model_validate(raw)

    def test_invalid_severity_raises(self):
        raw = {
            "user_id": "550e8400-e29b-41d4-a716-446655440000",
            "alert_type": "shield_bot_follower",
            "severity": "mega_critical",
            "title": "Test",
            "body": "Test",
            "channels": ["web_push"],
        }
        with pytest.raises(Exception):
            PushDeliverMessage.model_validate(raw)

    def test_invalid_channel_raises(self):
        raw = {
            "user_id": "550e8400-e29b-41d4-a716-446655440000",
            "alert_type": "shield_bot_follower",
            "severity": "high",
            "title": "Test",
            "body": "Test",
            "channels": ["carrier_pigeon"],
        }
        with pytest.raises(Exception):
            PushDeliverMessage.model_validate(raw)

    def test_serializes_to_web_push_payload(self):
        raw = {
            "user_id": "550e8400-e29b-41d4-a716-446655440000",
            "alert_type": "shield_bot_follower",
            "severity": "high",
            "title": "Suspicious account",
            "body": "An account you follow was flagged",
            "entity_id": "abc123",
            "entity_type": "account",
            "action_url": "/accounts?id=abc123",
            "channels": ["web_push"],
            "metadata": {},
            "created_at": "2026-05-20T12:00:00Z",
        }
        msg = PushDeliverMessage.model_validate(raw)
        payload = msg.to_web_push_payload()
        parsed = json.loads(payload)
        assert parsed["title"] == "Suspicious account"
        assert parsed["body"] == "An account you follow was flagged"
        assert parsed["data"]["action_url"] == "/accounts?id=abc123"
        assert parsed["data"]["alert_type"] == "shield_bot_follower"
        assert parsed["data"]["entity_id"] == "abc123"
```

- [ ] **Step 2: Verify test fails**

```bash
cd /Users/bob.jansen/projects/dissipate/services/push-notification
pip install -e ".[dev]" 2>/dev/null || true
python -m pytest tests/test_models.py -x 2>&1 | tail -5
```

Expected: `ModuleNotFoundError: No module named 'push_worker.models'`

- [ ] **Step 3: Implement models**

Create `services/push-notification/src/push_worker/models.py`:

```python
# SPDX-License-Identifier: AGPL-3.0-only
"""Pydantic models for push notification messages."""
from __future__ import annotations

import json
from datetime import datetime
from enum import StrEnum
from typing import Any, Optional

from pydantic import BaseModel, Field


class Severity(StrEnum):
    CRITICAL = "critical"
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"


class DeliveryChannel(StrEnum):
    WEB_PUSH = "web_push"
    EXTENSION = "extension"


class DeliveryStatus(StrEnum):
    PENDING = "pending"
    DELIVERED = "delivered"
    FAILED = "failed"
    CLICKED = "clicked"


class PushDeliverMessage(BaseModel):
    """Message consumed from q.push.deliver.

    Matches the output schema from the Shield worker (spec section "Output Message Schema").
    """

    user_id: str
    alert_type: str
    severity: Severity
    title: str
    body: str
    entity_id: Optional[str] = None
    entity_type: Optional[str] = None
    action_url: Optional[str] = None
    channels: list[DeliveryChannel]
    metadata: dict[str, Any] = Field(default_factory=dict)
    created_at: Optional[str] = None

    def to_web_push_payload(self) -> str:
        """Serialize to the JSON payload for the Web Push notification.

        This is what the service worker receives in its push event.
        """
        payload = {
            "title": self.title,
            "body": self.body,
            "icon": "/icon-192.png",
            "badge": "/badge-72.png",
            "tag": f"{self.alert_type}:{self.entity_id or 'general'}",
            "data": {
                "action_url": self.action_url or "/",
                "alert_type": self.alert_type,
                "entity_id": self.entity_id,
                "severity": self.severity.value,
            },
        }
        return json.dumps(payload)

    def to_extension_payload(self) -> dict[str, Any]:
        """Serialize to the payload relayed to the extension via WebSocket."""
        return {
            "type": "shield_alert",
            "user_id": self.user_id,
            "alert_type": self.alert_type,
            "severity": self.severity.value,
            "title": self.title,
            "body": self.body,
            "entity_id": self.entity_id,
            "entity_type": self.entity_type,
            "action_url": self.action_url,
            "metadata": self.metadata,
        }


class SubscriptionRecord(BaseModel):
    """A subscription row fetched from the database."""

    id: str
    user_id: str
    endpoint: str
    p256dh: str
    auth: str
    channel: str
    severity_floor: Severity = Severity.MEDIUM
```

- [ ] **Step 4: Verify tests pass**

```bash
cd /Users/bob.jansen/projects/dissipate/services/push-notification
python -m pytest tests/test_models.py -x -v
```

Expected: all 5 tests pass.

- [ ] **Step 5: Commit**

```bash
git add services/push-notification/src/push_worker/models.py services/push-notification/tests/test_models.py
git commit -m "feat(push-worker): add Pydantic models for push delivery messages"
```

---

## Task 6: Push Worker — Database Access Layer

**Files:**

- Create: `services/push-notification/src/push_worker/db.py`

- [ ] **Step 1: Implement database access**

Create `services/push-notification/src/push_worker/db.py`:

```python
# SPDX-License-Identifier: AGPL-3.0-only
"""Database access for the push notification worker.

Uses asyncpg directly (same pattern as campaign-detection and cognitive-enrichment).
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Optional
from uuid import uuid4

import asyncpg
import structlog

from .models import SubscriptionRecord, Severity

log = structlog.get_logger()


async def create_pool(database_url: str, min_size: int = 2, max_size: int = 10) -> asyncpg.Pool:
    """Create an asyncpg connection pool."""
    return await asyncpg.create_pool(database_url, min_size=min_size, max_size=max_size)


async def get_subscriptions_for_user(
    pool: asyncpg.Pool,
    user_id: str,
    channel: Optional[str] = None,
) -> list[SubscriptionRecord]:
    """Fetch all active subscriptions for a user, optionally filtered by channel."""
    async with pool.acquire() as conn:
        if channel:
            rows = await conn.fetch(
                """
                SELECT id, user_id, endpoint, p256dh, auth, channel, severity_floor
                FROM user_subscriptions
                WHERE user_id = $1
                  AND channel = $2
                  AND (expires_at IS NULL OR expires_at > NOW())
                """,
                user_id,
                channel,
            )
        else:
            rows = await conn.fetch(
                """
                SELECT id, user_id, endpoint, p256dh, auth, channel, severity_floor
                FROM user_subscriptions
                WHERE user_id = $1
                  AND (expires_at IS NULL OR expires_at > NOW())
                """,
                user_id,
            )
    return [
        SubscriptionRecord(
            id=str(row["id"]),
            user_id=str(row["user_id"]),
            endpoint=row["endpoint"],
            p256dh=row["p256dh"],
            auth=row["auth"],
            channel=row["channel"],
            severity_floor=Severity(row["severity_floor"]),
        )
        for row in rows
    ]


async def delete_subscription_by_endpoint(pool: asyncpg.Pool, endpoint: str) -> bool:
    """Remove a stale subscription (e.g. after 410 Gone). Returns True if deleted."""
    async with pool.acquire() as conn:
        result = await conn.execute(
            "DELETE FROM user_subscriptions WHERE endpoint = $1",
            endpoint,
        )
    return result == "DELETE 1"


async def log_delivery(
    pool: asyncpg.Pool,
    user_id: str,
    alert_type: str,
    entity_id: Optional[str],
    severity: str,
    channel: str,
    status: str,
    delivered_at: Optional[datetime] = None,
) -> str:
    """Insert a row into push_notification_log. Returns the log entry ID."""
    log_id = str(uuid4())
    async with pool.acquire() as conn:
        await conn.execute(
            """
            INSERT INTO push_notification_log
                (id, user_id, alert_type, entity_id, severity, channel, status, delivered_at, created_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
            """,
            log_id,
            user_id,
            alert_type,
            entity_id,
            severity,
            channel,
            status,
            delivered_at,
        )
    return log_id


async def update_delivery_status(
    pool: asyncpg.Pool,
    log_id: str,
    status: str,
    delivered_at: Optional[datetime] = None,
) -> None:
    """Update the status of a delivery log entry."""
    async with pool.acquire() as conn:
        if delivered_at:
            await conn.execute(
                """
                UPDATE push_notification_log
                SET status = $1, delivered_at = $2
                WHERE id = $3
                """,
                status,
                delivered_at,
                log_id,
            )
        else:
            await conn.execute(
                "UPDATE push_notification_log SET status = $1 WHERE id = $2",
                status,
                log_id,
            )
```

- [ ] **Step 2: Commit**

```bash
git add services/push-notification/src/push_worker/db.py
git commit -m "feat(push-worker): add asyncpg database access layer"
```

---

## Task 7: Push Worker — Web Push Delivery

**Files:**

- Create: `services/push-notification/src/push_worker/web_push.py`
- Create: `services/push-notification/tests/test_web_push.py`

- [ ] **Step 1: Write failing test for Web Push delivery**

Create `services/push-notification/tests/test_web_push.py`:

```python
# SPDX-License-Identifier: AGPL-3.0-only
"""Tests for Web Push delivery — VAPID signing and endpoint posting."""
from __future__ import annotations

import json
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from push_worker.web_push import WebPushSender, WebPushResult, WebPushError


class TestWebPushSender:
    """Test the Web Push sender handles success, 410 Gone, and 429 Rate Limit."""

    @pytest.fixture
    def sender(self):
        return WebPushSender(
            vapid_private_key="test_private_key",
            vapid_contact="mailto:test@example.com",
        )

    def test_build_subscription_info(self, sender):
        sub_info = sender._build_subscription_info(
            endpoint="https://push.example.com/send/abc123",
            p256dh="BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlULs",
            auth="tBHItJI5svbpC7v8",
        )
        assert sub_info["endpoint"] == "https://push.example.com/send/abc123"
        assert sub_info["keys"]["p256dh"] == "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlULs"
        assert sub_info["keys"]["auth"] == "tBHItJI5svbpC7v8"

    @patch("push_worker.web_push.webpush")
    def test_send_success_returns_delivered(self, mock_webpush, sender):
        mock_response = MagicMock()
        mock_response.status_code = 201
        mock_webpush.return_value = mock_response

        result = sender.send(
            endpoint="https://push.example.com/send/abc123",
            p256dh="BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlULs",
            auth="tBHItJI5svbpC7v8",
            payload='{"title":"Test","body":"Hello"}',
        )
        assert result == WebPushResult.DELIVERED
        mock_webpush.assert_called_once()

    @patch("push_worker.web_push.webpush")
    def test_send_410_returns_gone(self, mock_webpush, sender):
        from pywebpush import WebPushException
        mock_webpush.side_effect = WebPushException(
            "Push failed", response=MagicMock(status_code=410),
        )

        result = sender.send(
            endpoint="https://push.example.com/send/stale",
            p256dh="BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlULs",
            auth="tBHItJI5svbpC7v8",
            payload='{"title":"Test","body":"Hello"}',
        )
        assert result == WebPushResult.GONE

    @patch("push_worker.web_push.webpush")
    def test_send_429_returns_rate_limited(self, mock_webpush, sender):
        from pywebpush import WebPushException
        mock_response = MagicMock(status_code=429)
        mock_response.headers = {"Retry-After": "60"}
        mock_webpush.side_effect = WebPushException(
            "Rate limited", response=mock_response,
        )

        result = sender.send(
            endpoint="https://push.example.com/send/busy",
            p256dh="BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlULs",
            auth="tBHItJI5svbpC7v8",
            payload='{"title":"Test","body":"Hello"}',
        )
        assert result == WebPushResult.RATE_LIMITED

    @patch("push_worker.web_push.webpush")
    def test_send_500_returns_failed(self, mock_webpush, sender):
        from pywebpush import WebPushException
        mock_webpush.side_effect = WebPushException(
            "Server error", response=MagicMock(status_code=500),
        )

        result = sender.send(
            endpoint="https://push.example.com/send/broken",
            p256dh="BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlULs",
            auth="tBHItJI5svbpC7v8",
            payload='{"title":"Test","body":"Hello"}',
        )
        assert result == WebPushResult.FAILED
```

- [ ] **Step 2: Verify test fails**

```bash
cd /Users/bob.jansen/projects/dissipate/services/push-notification
python -m pytest tests/test_web_push.py -x 2>&1 | tail -5
```

Expected: `ModuleNotFoundError: No module named 'push_worker.web_push'`

- [ ] **Step 3: Implement web_push.py**

Create `services/push-notification/src/push_worker/web_push.py`:

```python
# SPDX-License-Identifier: AGPL-3.0-only
"""Web Push delivery — VAPID signing and HTTP POST to push endpoints.

Uses pywebpush for VAPID-signed Web Push Protocol (RFC 8030 / RFC 8291).
"""
from __future__ import annotations

from enum import StrEnum
from typing import Optional

import structlog
from pywebpush import webpush, WebPushException

log = structlog.get_logger()


class WebPushResult(StrEnum):
    DELIVERED = "delivered"
    GONE = "gone"
    RATE_LIMITED = "rate_limited"
    FAILED = "failed"


class WebPushError(Exception):
    """Raised on unrecoverable Web Push errors."""

    def __init__(self, message: str, status_code: Optional[int] = None):
        super().__init__(message)
        self.status_code = status_code


class WebPushSender:
    """Sends Web Push notifications using VAPID authentication.

    Instantiate once with the VAPID private key and reuse across deliveries.
    """

    def __init__(self, vapid_private_key: str, vapid_contact: str) -> None:
        self._vapid_private_key = vapid_private_key
        self._vapid_contact = vapid_contact

    def _build_subscription_info(
        self, endpoint: str, p256dh: str, auth: str
    ) -> dict:
        """Build the subscription_info dict expected by pywebpush."""
        return {
            "endpoint": endpoint,
            "keys": {
                "p256dh": p256dh,
                "auth": auth,
            },
        }

    def send(
        self,
        endpoint: str,
        p256dh: str,
        auth: str,
        payload: str,
    ) -> WebPushResult:
        """Send a Web Push notification.

        Returns a WebPushResult indicating the outcome:
        - DELIVERED: 201 Created — notification accepted by push service
        - GONE: 410 Gone — subscription is stale, caller should remove it
        - RATE_LIMITED: 429 Too Many Requests — caller should back off
        - FAILED: any other error
        """
        subscription_info = self._build_subscription_info(endpoint, p256dh, auth)

        try:
            response = webpush(
                subscription_info=subscription_info,
                data=payload,
                vapid_private_key=self._vapid_private_key,
                vapid_claims={"sub": self._vapid_contact},
                content_encoding="aes128gcm",
            )
            log.debug(
                "web_push_sent",
                endpoint=endpoint[:60],
                status=response.status_code,
            )
            return WebPushResult.DELIVERED

        except WebPushException as exc:
            status_code = getattr(exc.response, "status_code", None) if exc.response else None

            if status_code == 410:
                log.info("web_push_gone", endpoint=endpoint[:60])
                return WebPushResult.GONE

            if status_code == 429:
                retry_after = None
                if exc.response and hasattr(exc.response, "headers"):
                    retry_after = exc.response.headers.get("Retry-After")
                log.warning(
                    "web_push_rate_limited",
                    endpoint=endpoint[:60],
                    retry_after=retry_after,
                )
                return WebPushResult.RATE_LIMITED

            log.error(
                "web_push_failed",
                endpoint=endpoint[:60],
                status_code=status_code,
                error=str(exc),
            )
            return WebPushResult.FAILED

        except Exception as exc:
            log.error(
                "web_push_unexpected_error",
                endpoint=endpoint[:60],
                error=str(exc),
            )
            return WebPushResult.FAILED
```

- [ ] **Step 4: Verify tests pass**

```bash
cd /Users/bob.jansen/projects/dissipate/services/push-notification
python -m pytest tests/test_web_push.py -x -v
```

Expected: all 5 tests pass.

- [ ] **Step 5: Commit**

```bash
git add services/push-notification/src/push_worker/web_push.py services/push-notification/tests/test_web_push.py
git commit -m "feat(push-worker): add Web Push VAPID delivery with 410/429 handling"
```

---

## Task 8: Push Worker — Extension Relay

**Files:**

- Create: `services/push-notification/src/push_worker/extension_relay.py`
- Create: `services/push-notification/tests/test_extension_relay.py`

- [ ] **Step 1: Write failing test for extension relay**

Create `services/push-notification/tests/test_extension_relay.py`:

```python
# SPDX-License-Identifier: AGPL-3.0-only
"""Tests for extension relay — publishes messages to RabbitMQ for WebSocket gateway."""
from __future__ import annotations

import json
from unittest.mock import AsyncMock, MagicMock, patch, call

import pytest

from push_worker.extension_relay import ExtensionRelay
from push_worker.models import PushDeliverMessage, Severity, DeliveryChannel


class TestExtensionRelay:
    """Test the extension relay publishes to the correct exchange/routing key."""

    @pytest.fixture
    def relay(self):
        mock_channel = AsyncMock()
        mock_exchange = AsyncMock()
        mock_channel.declare_exchange = AsyncMock(return_value=mock_exchange)
        r = ExtensionRelay.__new__(ExtensionRelay)
        r._channel = mock_channel
        r._exchange = mock_exchange
        return r

    @pytest.fixture
    def sample_message(self):
        return PushDeliverMessage(
            user_id="550e8400-e29b-41d4-a716-446655440000",
            alert_type="shield_bot_follower",
            severity=Severity.HIGH,
            title="Suspicious account",
            body="A flagged account was detected",
            entity_id="abc123",
            entity_type="account",
            action_url="/accounts?id=abc123",
            channels=[DeliveryChannel.EXTENSION],
            metadata={"scores": {"coordination": 0.82}},
        )

    @pytest.mark.asyncio
    async def test_publish_sends_to_correct_routing_key(self, relay, sample_message):
        await relay.publish(sample_message)

        relay._exchange.publish.assert_called_once()
        call_args = relay._exchange.publish.call_args
        routing_key = call_args.kwargs.get("routing_key") or call_args[1].get("routing_key")
        assert routing_key == "push.extension"

    @pytest.mark.asyncio
    async def test_publish_payload_contains_shield_alert_type(self, relay, sample_message):
        await relay.publish(sample_message)

        call_args = relay._exchange.publish.call_args
        message_arg = call_args.args[0] if call_args.args else call_args.kwargs["message"]
        body = json.loads(message_arg.body.decode())
        assert body["type"] == "shield_alert"
        assert body["alert_type"] == "shield_bot_follower"
        assert body["user_id"] == "550e8400-e29b-41d4-a716-446655440000"

    @pytest.mark.asyncio
    async def test_publish_returns_true_on_success(self, relay, sample_message):
        result = await relay.publish(sample_message)
        assert result is True

    @pytest.mark.asyncio
    async def test_publish_returns_false_on_error(self, relay, sample_message):
        relay._exchange.publish.side_effect = Exception("Connection lost")
        result = await relay.publish(sample_message)
        assert result is False
```

- [ ] **Step 2: Verify test fails**

```bash
cd /Users/bob.jansen/projects/dissipate/services/push-notification
python -m pytest tests/test_extension_relay.py -x 2>&1 | tail -5
```

Expected: `ModuleNotFoundError: No module named 'push_worker.extension_relay'`

- [ ] **Step 3: Implement extension_relay.py**

Create `services/push-notification/src/push_worker/extension_relay.py`:

```python
# SPDX-License-Identifier: AGPL-3.0-only
"""Extension relay — publishes push messages to the WebSocket gateway via RabbitMQ.

The WebSocket gateway consumes from the `alerts.trigger` exchange and relays
messages to connected extension clients over WebSocket. This module publishes
extension-targeted notifications using the `push.extension` routing key.
"""
from __future__ import annotations

import json

import aio_pika
import structlog

from .models import PushDeliverMessage

log = structlog.get_logger()

EXCHANGE_NAME = "alerts.trigger"
ROUTING_KEY = "push.extension"


class ExtensionRelay:
    """Publishes extension-targeted push messages to the alerts.trigger exchange."""

    def __init__(self, channel: aio_pika.abc.AbstractChannel) -> None:
        self._channel = channel
        self._exchange: aio_pika.abc.AbstractExchange | None = None

    async def setup(self) -> None:
        """Declare (or redeclare) the alerts.trigger exchange."""
        self._exchange = await self._channel.declare_exchange(
            EXCHANGE_NAME,
            aio_pika.ExchangeType.TOPIC,
            durable=True,
        )
        log.info("extension_relay_ready", exchange=EXCHANGE_NAME)

    async def publish(self, message: PushDeliverMessage) -> bool:
        """Publish a push message for extension delivery.

        Returns True on success, False on failure.
        """
        if self._exchange is None:
            log.error("extension_relay_not_initialized")
            return False

        payload = message.to_extension_payload()
        try:
            await self._exchange.publish(
                aio_pika.Message(
                    body=json.dumps(payload).encode(),
                    content_type="application/json",
                    delivery_mode=aio_pika.DeliveryMode.PERSISTENT,
                ),
                routing_key=ROUTING_KEY,
            )
            log.debug(
                "extension_relay_published",
                user_id=message.user_id,
                alert_type=message.alert_type,
            )
            return True

        except Exception as exc:
            log.error(
                "extension_relay_publish_failed",
                user_id=message.user_id,
                error=str(exc),
            )
            return False
```

- [ ] **Step 4: Verify tests pass**

```bash
cd /Users/bob.jansen/projects/dissipate/services/push-notification
python -m pytest tests/test_extension_relay.py -x -v
```

Expected: all 4 tests pass.

- [ ] **Step 5: Commit**

```bash
git add services/push-notification/src/push_worker/extension_relay.py services/push-notification/tests/test_extension_relay.py
git commit -m "feat(push-worker): add extension relay for WebSocket gateway delivery"
```

---

## Task 9: Push Worker — Main Worker (Message Consumer + Delivery Orchestration)

**Files:**

- Create: `services/push-notification/tests/test_worker.py`
- Implement: `services/push-notification/src/push_worker/worker.py`

- [ ] **Step 1: Write failing test for the worker**

Create `services/push-notification/tests/test_worker.py`:

```python
# SPDX-License-Identifier: AGPL-3.0-only
"""Tests for the PushWorker — message handling and delivery orchestration."""
from __future__ import annotations

import json
from datetime import datetime, timezone
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from push_worker.worker import PushWorker
from push_worker.models import (
    PushDeliverMessage,
    SubscriptionRecord,
    Severity,
    DeliveryChannel,
)
from push_worker.web_push import WebPushResult


def _make_message(channels=None, severity="high"):
    return PushDeliverMessage(
        user_id="550e8400-e29b-41d4-a716-446655440000",
        alert_type="shield_bot_follower",
        severity=Severity(severity),
        title="Suspicious account",
        body="A flagged account was detected",
        entity_id="abc123",
        entity_type="account",
        action_url="/accounts?id=abc123",
        channels=channels or [DeliveryChannel.WEB_PUSH],
        metadata={},
    )


def _make_subscription(channel="web_push", severity_floor="medium"):
    return SubscriptionRecord(
        id="sub-1",
        user_id="550e8400-e29b-41d4-a716-446655440000",
        endpoint="https://push.example.com/send/abc",
        p256dh="BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlULs",
        auth="tBHItJI5svbpC7v8",
        channel=channel,
        severity_floor=Severity(severity_floor),
    )


class TestSeverityGating:
    """Verify messages below the subscription's severity floor are skipped."""

    def test_high_severity_passes_medium_floor(self):
        worker = PushWorker.__new__(PushWorker)
        msg = _make_message(severity="high")
        sub = _make_subscription(severity_floor="medium")
        assert worker._passes_severity_gate(msg, sub) is True

    def test_low_severity_blocked_by_medium_floor(self):
        worker = PushWorker.__new__(PushWorker)
        msg = _make_message(severity="low")
        sub = _make_subscription(severity_floor="medium")
        assert worker._passes_severity_gate(msg, sub) is False

    def test_medium_severity_passes_medium_floor(self):
        worker = PushWorker.__new__(PushWorker)
        msg = _make_message(severity="medium")
        sub = _make_subscription(severity_floor="medium")
        assert worker._passes_severity_gate(msg, sub) is True

    def test_critical_passes_any_floor(self):
        worker = PushWorker.__new__(PushWorker)
        msg = _make_message(severity="critical")
        sub = _make_subscription(severity_floor="high")
        assert worker._passes_severity_gate(msg, sub) is True


class TestDeliverWebPush:
    """Test Web Push delivery flow including 410 cleanup."""

    @pytest.mark.asyncio
    async def test_successful_delivery_logs_delivered(self):
        worker = PushWorker.__new__(PushWorker)
        worker._web_push_sender = MagicMock()
        worker._web_push_sender.send.return_value = WebPushResult.DELIVERED
        worker._pool = AsyncMock()

        with patch("push_worker.worker.log_delivery", new_callable=AsyncMock) as mock_log:
            mock_log.return_value = "log-1"
            with patch("push_worker.worker.update_delivery_status", new_callable=AsyncMock) as mock_update:
                await worker._deliver_web_push(
                    _make_message(),
                    _make_subscription(),
                )
                mock_log.assert_called_once()
                mock_update.assert_called_once()
                update_args = mock_update.call_args
                assert update_args[1]["status"] == "delivered" or update_args[0][2] == "delivered"

    @pytest.mark.asyncio
    async def test_410_gone_removes_subscription(self):
        worker = PushWorker.__new__(PushWorker)
        worker._web_push_sender = MagicMock()
        worker._web_push_sender.send.return_value = WebPushResult.GONE
        worker._pool = AsyncMock()

        with patch("push_worker.worker.log_delivery", new_callable=AsyncMock) as mock_log:
            mock_log.return_value = "log-1"
            with patch("push_worker.worker.update_delivery_status", new_callable=AsyncMock):
                with patch("push_worker.worker.delete_subscription_by_endpoint", new_callable=AsyncMock) as mock_delete:
                    await worker._deliver_web_push(
                        _make_message(),
                        _make_subscription(),
                    )
                    mock_delete.assert_called_once_with(
                        worker._pool, "https://push.example.com/send/abc"
                    )
```

- [ ] **Step 2: Verify test fails**

```bash
cd /Users/bob.jansen/projects/dissipate/services/push-notification
python -m pytest tests/test_worker.py -x 2>&1 | tail -5
```

Expected: `ModuleNotFoundError: No module named 'push_worker.worker'`

- [ ] **Step 3: Implement worker.py**

Create `services/push-notification/src/push_worker/worker.py`:

```python
# SPDX-License-Identifier: AGPL-3.0-only
"""PushWorker — RabbitMQ consumer that orchestrates push notification delivery.

Consumes from q.push.deliver, resolves subscriptions, applies severity gating,
delivers via Web Push and/or extension relay, and logs all delivery attempts.
"""
from __future__ import annotations

import asyncio
import json
import signal
from datetime import datetime, timezone
from typing import Optional

import aio_pika
import asyncpg
import structlog

from .config import (
    get_database_url,
    get_max_retry_attempts,
    get_prefetch_count,
    get_rabbitmq_url,
    get_retry_base_delay_seconds,
    get_vapid_contact_email,
    get_vapid_private_key,
    get_vapid_public_key,
)
from .db import (
    create_pool,
    delete_subscription_by_endpoint,
    get_subscriptions_for_user,
    log_delivery,
    update_delivery_status,
)
from .extension_relay import ExtensionRelay
from .models import (
    DeliveryChannel,
    PushDeliverMessage,
    Severity,
    SubscriptionRecord,
)
from .web_push import WebPushResult, WebPushSender

log = structlog.get_logger()

QUEUE_NAME = "q.push.deliver"

# Severity ordering for gating: index = priority (higher = more severe)
_SEVERITY_ORDER = [Severity.LOW, Severity.MEDIUM, Severity.HIGH, Severity.CRITICAL]


class PushWorker:
    """Consumes push delivery messages and dispatches to Web Push / extension relay."""

    def __init__(self) -> None:
        self._pool: Optional[asyncpg.Pool] = None
        self._connection: Optional[aio_pika.abc.AbstractRobustConnection] = None
        self._channel: Optional[aio_pika.abc.AbstractChannel] = None
        self._web_push_sender: Optional[WebPushSender] = None
        self._extension_relay: Optional[ExtensionRelay] = None
        self._shutdown_event = asyncio.Event()
        self._max_retries = 3
        self._retry_base_delay = 2.0

    # ------------------------------------------------------------------
    # Lifecycle
    # ------------------------------------------------------------------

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

        log.info("push_worker_starting")

        # Database
        self._pool = await create_pool(get_database_url())

        # Web Push sender
        self._web_push_sender = WebPushSender(
            vapid_private_key=get_vapid_private_key(),
            vapid_contact=get_vapid_contact_email(),
        )

        # Retry config
        self._max_retries = get_max_retry_attempts()
        self._retry_base_delay = get_retry_base_delay_seconds()

        # RabbitMQ
        self._connection = await aio_pika.connect_robust(get_rabbitmq_url())
        self._channel = await self._connection.channel()
        await self._channel.set_qos(prefetch_count=get_prefetch_count())

        # Extension relay (shares the AMQP channel)
        relay_channel = await self._connection.channel()
        self._extension_relay = ExtensionRelay(relay_channel)
        await self._extension_relay.setup()

        # Consume
        queue = await self._channel.declare_queue(
            QUEUE_NAME, durable=True, passive=True,
        )
        await queue.consume(self._on_message)

        log.info("push_worker_ready", queue=QUEUE_NAME)
        await self._shutdown_event.wait()
        await self._shutdown()

    async def _shutdown(self) -> None:
        log.info("push_worker_shutting_down")
        if self._connection and not self._connection.is_closed:
            await self._connection.close()
        if self._pool:
            await self._pool.close()
        log.info("push_worker_shutdown_complete")

    # ------------------------------------------------------------------
    # Message handling
    # ------------------------------------------------------------------

    async def _on_message(self, message: aio_pika.IncomingMessage) -> None:
        async with message.process(requeue=True):
            try:
                body = json.loads(message.body.decode())
                msg = PushDeliverMessage.model_validate(body)
            except Exception as exc:
                log.warning("push_message_parse_error", error=str(exc))
                return

            await self._handle_delivery(msg)

    async def _handle_delivery(self, msg: PushDeliverMessage) -> None:
        """Route message to Web Push and/or extension relay based on channels."""
        logger = log.bind(
            user_id=msg.user_id,
            alert_type=msg.alert_type,
            severity=msg.severity.value,
        )

        if DeliveryChannel.WEB_PUSH in msg.channels:
            subs = await get_subscriptions_for_user(
                self._pool, msg.user_id, channel="web_push",
            )
            logger.info("web_push_subscriptions_found", count=len(subs))
            for sub in subs:
                if self._passes_severity_gate(msg, sub):
                    await self._deliver_web_push(msg, sub)
                else:
                    logger.debug(
                        "web_push_severity_gated",
                        msg_severity=msg.severity.value,
                        floor=sub.severity_floor.value,
                    )

        if DeliveryChannel.EXTENSION in msg.channels:
            if self._extension_relay:
                success = await self._extension_relay.publish(msg)
                if success:
                    await log_delivery(
                        self._pool,
                        user_id=msg.user_id,
                        alert_type=msg.alert_type,
                        entity_id=msg.entity_id,
                        severity=msg.severity.value,
                        channel="extension",
                        status="delivered",
                        delivered_at=datetime.now(timezone.utc),
                    )
                else:
                    await log_delivery(
                        self._pool,
                        user_id=msg.user_id,
                        alert_type=msg.alert_type,
                        entity_id=msg.entity_id,
                        severity=msg.severity.value,
                        channel="extension",
                        status="failed",
                    )

    # ------------------------------------------------------------------
    # Severity gating
    # ------------------------------------------------------------------

    def _passes_severity_gate(
        self, msg: PushDeliverMessage, sub: SubscriptionRecord
    ) -> bool:
        """Check if the message severity meets or exceeds the subscription floor."""
        msg_idx = _SEVERITY_ORDER.index(msg.severity) if msg.severity in _SEVERITY_ORDER else 0
        floor_idx = _SEVERITY_ORDER.index(sub.severity_floor) if sub.severity_floor in _SEVERITY_ORDER else 0
        return msg_idx >= floor_idx

    # ------------------------------------------------------------------
    # Web Push delivery with retry
    # ------------------------------------------------------------------

    async def _deliver_web_push(
        self, msg: PushDeliverMessage, sub: SubscriptionRecord
    ) -> None:
        """Deliver a single Web Push notification with retry on rate limiting."""
        payload = msg.to_web_push_payload()

        # Log initial pending delivery
        log_id = await log_delivery(
            self._pool,
            user_id=msg.user_id,
            alert_type=msg.alert_type,
            entity_id=msg.entity_id,
            severity=msg.severity.value,
            channel="web_push",
            status="pending",
        )

        result = WebPushResult.FAILED
        for attempt in range(self._max_retries):
            result = self._web_push_sender.send(
                endpoint=sub.endpoint,
                p256dh=sub.p256dh,
                auth=sub.auth,
                payload=payload,
            )

            if result == WebPushResult.DELIVERED:
                await update_delivery_status(
                    self._pool, log_id,
                    status="delivered",
                    delivered_at=datetime.now(timezone.utc),
                )
                log.info("web_push_delivered", user_id=msg.user_id, endpoint=sub.endpoint[:40])
                return

            if result == WebPushResult.GONE:
                await delete_subscription_by_endpoint(self._pool, sub.endpoint)
                await update_delivery_status(self._pool, log_id, status="failed")
                log.info("web_push_subscription_removed", endpoint=sub.endpoint[:40])
                return

            if result == WebPushResult.RATE_LIMITED:
                delay = self._retry_base_delay * (2 ** attempt)
                log.warning(
                    "web_push_retry",
                    attempt=attempt + 1,
                    delay_s=delay,
                    endpoint=sub.endpoint[:40],
                )
                await asyncio.sleep(delay)
                continue

            # FAILED — no retry for non-rate-limit errors
            break

        await update_delivery_status(self._pool, log_id, status="failed")
        log.error(
            "web_push_delivery_failed",
            user_id=msg.user_id,
            endpoint=sub.endpoint[:40],
            last_result=result.value,
        )
```

- [ ] **Step 4: Verify tests pass**

```bash
cd /Users/bob.jansen/projects/dissipate/services/push-notification
python -m pytest tests/test_worker.py -x -v
```

Expected: all 6 tests pass.

- [ ] **Step 5: Commit**

```bash
git add services/push-notification/src/push_worker/worker.py services/push-notification/tests/test_worker.py
git commit -m "feat(push-worker): add main worker with severity gating, retry, and 410 cleanup"
```

---

## Task 10: Docker Compose — Push Worker Service

**Files:**

- Modify: `docker-compose.dev.yml`

- [ ] **Step 1: Add push-worker service to docker-compose.dev.yml**

Add the following service definition in the Python Feature Workers section (after `campaign-detection`):

```yaml
push-worker:
  build:
    context: .
    dockerfile: services/push-notification/Dockerfile
  container_name: dissipate-push-worker
  restart: on-failure
  environment:
    DATABASE_URL: postgresql://dissipate:dissipate_dev@postgres:5432/dissipate_dev
    RABBITMQ_URL: amqp://dissipate_dev:dissipate_dev@rabbitmq:5672/dissipate
    VAPID_PRIVATE_KEY: ${VAPID_PRIVATE_KEY:-}
    VAPID_PUBLIC_KEY: ${VAPID_PUBLIC_KEY:-}
    VAPID_CONTACT_EMAIL: mailto:bobjansen@pm.me
    PREFETCH_COUNT: '10'
    PUSH_MAX_RETRIES: '3'
    PUSH_RETRY_BASE_DELAY_S: '2.0'
  depends_on:
    postgres:
      condition: service_healthy
    rabbitmq:
      condition: service_healthy
  networks:
    - dissipate-dev
```

- [ ] **Step 2: Verify Dockerfile builds**

```bash
cd /Users/bob.jansen/projects/dissipate
docker compose -f docker-compose.dev.yml build push-worker
```

Expected: successful build, image created.

- [ ] **Step 3: Commit**

```bash
git add docker-compose.dev.yml
git commit -m "infra(compose): add push-worker service to dev environment"
```

---

## Task 11: NestJS API — Notifications Module (Scaffold + DTOs)

**Files:**

- Create: `apps/api/src/app/modules/notifications/notifications.module.ts`
- Create: `apps/api/src/app/modules/notifications/dto/subscribe.dto.ts`
- Create: `apps/api/src/app/modules/notifications/dto/preferences.dto.ts`

- [ ] **Step 1: Create subscribe DTO**

Create `apps/api/src/app/modules/notifications/dto/subscribe.dto.ts`:

```typescript
import { IsString, IsOptional, IsEnum, IsNotEmpty } from 'class-validator';

export class SubscribeDto {
  @IsString()
  @IsNotEmpty()
  endpoint: string;

  @IsString()
  @IsNotEmpty()
  p256dh: string;

  @IsString()
  @IsNotEmpty()
  auth: string;

  @IsOptional()
  @IsEnum(['web_push', 'extension'])
  channel?: 'web_push' | 'extension' = 'web_push';
}

export class UnsubscribeDto {
  @IsString()
  @IsNotEmpty()
  endpoint: string;
}
```

- [ ] **Step 2: Create preferences DTO**

Create `apps/api/src/app/modules/notifications/dto/preferences.dto.ts`:

```typescript
import {
  IsOptional,
  IsString,
  IsBoolean,
  IsInt,
  Min,
  Max,
  IsObject,
  IsEnum,
} from 'class-validator';

export class UpdatePreferencesDto {
  @IsOptional()
  @IsObject()
  categories?: Record<string, { enabled: boolean; min_severity?: string }>;

  @IsOptional()
  @IsEnum(['critical', 'high', 'medium', 'low'])
  severity_floor?: 'critical' | 'high' | 'medium' | 'low';

  @IsOptional()
  @IsBoolean()
  digest_enabled?: boolean;

  @IsOptional()
  @IsInt()
  @Min(60)
  @Max(3600)
  digest_interval?: number;
}
```

- [ ] **Step 3: Create the module file**

Create `apps/api/src/app/modules/notifications/notifications.module.ts`:

```typescript
import { Module } from '@nestjs/common';
import { NotificationsController } from './notifications.controller';
import { NotificationsRepository } from './notifications.repository';

@Module({
  controllers: [NotificationsController],
  providers: [NotificationsRepository],
})
export class NotificationsModule {}
```

- [ ] **Step 4: Commit**

```bash
git add apps/api/src/app/modules/notifications/
git commit -m "feat(api): scaffold notifications module with DTOs"
```

---

## Task 12: NestJS API — Notifications Repository

**Files:**

- Create: `apps/api/src/app/modules/notifications/notifications.repository.ts`

- [ ] **Step 1: Implement the repository**

Create `apps/api/src/app/modules/notifications/notifications.repository.ts`:

```typescript
import { Injectable } from '@nestjs/common';
import { sql, eq, and, desc, gte } from 'drizzle-orm';
import { BaseRepository } from '../../../../../../libs/common/database/base.repository';
import { userSubscriptions } from '../../../../../../infrastructure/database/schema/user-subscriptions.schema';
import { pushNotificationLog } from '../../../../../../infrastructure/database/schema/push-notification-log.schema';

type Subscription = typeof userSubscriptions.$inferSelect;
type NotificationLog = typeof pushNotificationLog.$inferSelect;

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
}

@Injectable()
export class NotificationsRepository extends BaseRepository {
  protected readonly cachePrefix = 'notifications';

  // ------------------------------------------------------------------
  // Subscriptions
  // ------------------------------------------------------------------

  async subscribe(
    userId: string,
    endpoint: string,
    p256dh: string,
    auth: string,
    channel: string = 'web_push'
  ): Promise<Subscription> {
    // Upsert: if endpoint already exists, update keys and user
    const [row] = await this.db
      .insert(userSubscriptions)
      .values({
        user_id: userId,
        endpoint,
        p256dh,
        auth,
        channel,
      })
      .onConflictDoUpdate({
        target: userSubscriptions.endpoint,
        set: {
          user_id: userId,
          p256dh,
          auth,
          channel,
          updated_at: new Date(),
        },
      })
      .returning();
    return row;
  }

  async unsubscribe(userId: string, endpoint: string): Promise<boolean> {
    const result = await this.db
      .delete(userSubscriptions)
      .where(and(eq(userSubscriptions.user_id, userId), eq(userSubscriptions.endpoint, endpoint)))
      .returning();
    return result.length > 0;
  }

  // ------------------------------------------------------------------
  // Preferences
  // ------------------------------------------------------------------

  async getPreferences(userId: string): Promise<Subscription[]> {
    return this.db.select().from(userSubscriptions).where(eq(userSubscriptions.user_id, userId));
  }

  async updatePreferences(
    userId: string,
    updates: {
      categories?: Record<string, unknown>;
      severity_floor?: string;
      digest_enabled?: boolean;
      digest_interval?: number;
    }
  ): Promise<Subscription[]> {
    const setClause: Partial<Record<string, unknown>> = {
      updated_at: new Date(),
    };
    if (updates.categories !== undefined) setClause.categories = updates.categories;
    if (updates.severity_floor !== undefined) setClause.severity_floor = updates.severity_floor;
    if (updates.digest_enabled !== undefined) setClause.digest_enabled = updates.digest_enabled;
    if (updates.digest_interval !== undefined) setClause.digest_interval = updates.digest_interval;

    return this.db
      .update(userSubscriptions)
      .set(setClause as any)
      .where(eq(userSubscriptions.user_id, userId))
      .returning();
  }

  // ------------------------------------------------------------------
  // Notification history
  // ------------------------------------------------------------------

  async getHistory(
    userId: string,
    params: { page?: number; limit?: number; since?: string }
  ): Promise<{ data: NotificationLog[]; meta: PaginationMeta }> {
    const page = params.page ?? 1;
    const limit = Math.min(params.limit ?? 25, 100);
    const offset = (page - 1) * limit;

    const conditions = [eq(pushNotificationLog.user_id, userId)];
    if (params.since) {
      conditions.push(gte(pushNotificationLog.created_at, new Date(params.since)));
    }
    const where = conditions.length === 1 ? conditions[0] : and(...conditions);

    const data = await this.db
      .select()
      .from(pushNotificationLog)
      .where(where)
      .orderBy(desc(pushNotificationLog.created_at))
      .limit(limit)
      .offset(offset);

    const [countRow] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(pushNotificationLog)
      .where(where);

    return { data, meta: { total: countRow?.count ?? 0, page, limit } };
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/api/src/app/modules/notifications/notifications.repository.ts
git commit -m "feat(api): add notifications repository with subscription CRUD and history"
```

---

## Task 13: NestJS API — Notifications Controller

**Files:**

- Create: `apps/api/src/app/modules/notifications/notifications.controller.ts`

- [ ] **Step 1: Implement the controller**

Create `apps/api/src/app/modules/notifications/notifications.controller.ts`:

```typescript
import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Query,
  Request,
  ParseIntPipe,
  DefaultValuePipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { NotificationsRepository } from './notifications.repository';
import { SubscribeDto, UnsubscribeDto } from './dto/subscribe.dto';
import { UpdatePreferencesDto } from './dto/preferences.dto';

@Controller({ path: 'notifications', version: '1' })
export class NotificationsController {
  constructor(private readonly repo: NotificationsRepository) {}

  /**
   * POST /v1/notifications/subscribe
   * Register a Web Push or extension subscription for the authenticated user.
   */
  @Post('subscribe')
  @HttpCode(HttpStatus.CREATED)
  async subscribe(@Body() dto: SubscribeDto, @Request() req: any) {
    const userId = req.user.sub;
    const subscription = await this.repo.subscribe(
      userId,
      dto.endpoint,
      dto.p256dh,
      dto.auth,
      dto.channel ?? 'web_push'
    );
    return { ok: true, subscription };
  }

  /**
   * DELETE /v1/notifications/subscribe
   * Remove a subscription by endpoint for the authenticated user.
   */
  @Delete('subscribe')
  @HttpCode(HttpStatus.OK)
  async unsubscribe(@Body() dto: UnsubscribeDto, @Request() req: any) {
    const userId = req.user.sub;
    const removed = await this.repo.unsubscribe(userId, dto.endpoint);
    return { ok: removed };
  }

  /**
   * GET /v1/notifications/preferences
   * Get all notification subscriptions and their preferences for the user.
   */
  @Get('preferences')
  async getPreferences(@Request() req: any) {
    const userId = req.user.sub;
    const subscriptions = await this.repo.getPreferences(userId);
    return { subscriptions };
  }

  /**
   * PUT /v1/notifications/preferences
   * Update notification preferences (categories, severity floor, digest settings)
   * for all subscriptions belonging to the user.
   */
  @Put('preferences')
  async updatePreferences(@Body() dto: UpdatePreferencesDto, @Request() req: any) {
    const userId = req.user.sub;
    const updated = await this.repo.updatePreferences(userId, {
      categories: dto.categories,
      severity_floor: dto.severity_floor,
      digest_enabled: dto.digest_enabled,
      digest_interval: dto.digest_interval,
    });
    return { ok: true, subscriptions: updated };
  }

  /**
   * GET /v1/notifications/history
   * Get the push notification delivery log for the authenticated user.
   */
  @Get('history')
  async getHistory(
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(25), ParseIntPipe) limit: number,
    @Query('since') since?: string,
    @Request() req?: any
  ) {
    const userId = req.user.sub;
    return this.repo.getHistory(userId, { page, limit, since });
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/api/src/app/modules/notifications/notifications.controller.ts
git commit -m "feat(api): add notifications controller with subscribe/unsubscribe/preferences/history"
```

---

## Task 14: NestJS API — Register Module

**Files:**

- Modify: `apps/api/src/app.module.ts`

- [ ] **Step 1: Import NotificationsModule in AppModule**

Add the import at the top of `apps/api/src/app.module.ts`:

```typescript
import { NotificationsModule } from './app/modules/notifications/notifications.module';
```

Add `NotificationsModule` to the `imports` array, after `InvestigationsModule`:

```typescript
  imports: [
    // ... existing imports ...
    InvestigationsModule,
    NotificationsModule,
  ],
```

- [ ] **Step 2: Verify the API compiles**

```bash
cd /Users/bob.jansen/projects/dissipate
pnpm --filter @dissipate/api build
```

Expected: successful compilation with no errors.

- [ ] **Step 3: Commit**

```bash
git add apps/api/src/app.module.ts
git commit -m "feat(api): register NotificationsModule in AppModule"
```

---

## Task 15: Dashboard — Service Worker for Web Push

**Files:**

- Create: `apps/dashboard/public/push-sw.js`

- [ ] **Step 1: Create the service worker**

Create `apps/dashboard/public/push-sw.js`:

```javascript
// Push Notification Service Worker for Dissipate Dashboard
// Handles incoming push events and notification click actions.

self.addEventListener('push', function (event) {
  if (!event.data) {
    return;
  }

  let payload;
  try {
    payload = event.data.json();
  } catch (e) {
    console.warn('[push-sw] Failed to parse push payload:', e);
    return;
  }

  const title = payload.title || 'Dissipate Alert';
  const options = {
    body: payload.body || '',
    icon: payload.icon || '/icon-192.png',
    badge: payload.badge || '/badge-72.png',
    tag: payload.tag || 'dissipate-alert',
    renotify: true,
    data: payload.data || {},
    actions: [
      { action: 'view', title: 'View' },
      { action: 'dismiss', title: 'Dismiss' },
    ],
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();

  var actionUrl = '/';
  if (event.notification.data && event.notification.data.action_url) {
    actionUrl = event.notification.data.action_url;
  }

  // If the user clicked the dismiss action, just close
  if (event.action === 'dismiss') {
    return;
  }

  // Focus an existing dashboard tab or open a new one
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clientList) {
      // Try to focus an existing dashboard tab
      for (var i = 0; i < clientList.length; i++) {
        var client = clientList[i];
        if (client.url.includes(self.location.origin) && 'focus' in client) {
          client.focus();
          client.navigate(actionUrl);
          return;
        }
      }
      // No existing tab — open a new one
      if (clients.openWindow) {
        return clients.openWindow(actionUrl);
      }
    })
  );
});

self.addEventListener('notificationclose', function (event) {
  // Optional: track notification dismissals for analytics
  // Could send a beacon to the API to update push_notification_log.clicked_at
});
```

- [ ] **Step 2: Commit**

```bash
git add apps/dashboard/public/push-sw.js
git commit -m "feat(dashboard): add Web Push service worker for browser notifications"
```

---

## Task 16: Dashboard — Push Subscription Registration

**Files:**

- Create: `apps/dashboard/src/lib/push-subscription.ts`

- [ ] **Step 1: Implement push subscription registration logic**

Create `apps/dashboard/src/lib/push-subscription.ts`:

```typescript
/**
 * Web Push subscription management for the Dissipate dashboard.
 *
 * Registers the push-sw.js service worker, subscribes to push notifications
 * using the VAPID public key, and sends the subscription to the API.
 */

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || '';
const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

/**
 * Convert a base64url VAPID key to a Uint8Array for PushManager.subscribe().
 */
function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

/**
 * Check if push notifications are supported and permitted.
 */
export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

/**
 * Register the push service worker and subscribe to Web Push.
 * Sends the subscription to the API endpoint.
 *
 * @param authToken - JWT bearer token for the authenticated user
 * @returns The PushSubscription object, or null if registration failed
 */
export async function registerPushSubscription(
  authToken: string
): Promise<PushSubscription | null> {
  if (!isPushSupported()) {
    console.warn('[push] Web Push not supported in this browser');
    return null;
  }

  if (!VAPID_PUBLIC_KEY) {
    console.warn('[push] VAPID_PUBLIC_KEY not configured');
    return null;
  }

  // Request notification permission
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    console.info('[push] Notification permission denied');
    return null;
  }

  // Register service worker
  const registration = await navigator.serviceWorker.register('/push-sw.js', {
    scope: '/',
  });
  await navigator.serviceWorker.ready;

  // Subscribe to push
  const applicationServerKey = urlBase64ToUint8Array(VAPID_PUBLIC_KEY);
  let subscription = await registration.pushManager.getSubscription();

  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey,
    });
  }

  // Extract keys
  const subJson = subscription.toJSON();
  const endpoint = subJson.endpoint!;
  const p256dh = subJson.keys!.p256dh!;
  const auth = subJson.keys!.auth!;

  // Send subscription to API
  const response = await fetch(`${API_BASE}/v1/notifications/subscribe`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    },
    body: JSON.stringify({ endpoint, p256dh, auth, channel: 'web_push' }),
  });

  if (!response.ok) {
    console.error('[push] Failed to register subscription with API:', response.status);
    return null;
  }

  console.info('[push] Subscription registered successfully');
  return subscription;
}

/**
 * Unsubscribe from Web Push and remove from API.
 *
 * @param authToken - JWT bearer token for the authenticated user
 */
export async function unregisterPushSubscription(authToken: string): Promise<boolean> {
  if (!isPushSupported()) return false;

  const registration = await navigator.serviceWorker.getRegistration('/');
  if (!registration) return false;

  const subscription = await registration.pushManager.getSubscription();
  if (!subscription) return false;

  const endpoint = subscription.endpoint;

  // Unsubscribe locally
  await subscription.unsubscribe();

  // Remove from API
  const response = await fetch(`${API_BASE}/v1/notifications/subscribe`, {
    method: 'DELETE',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    },
    body: JSON.stringify({ endpoint }),
  });

  return response.ok;
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/dashboard/src/lib/push-subscription.ts
git commit -m "feat(dashboard): add push subscription registration and VAPID key exchange"
```

---

## Task 17: VAPID Key Generation Script

**Files:**

- Create: `scripts/generate-vapid-keys.sh`

- [ ] **Step 1: Create the VAPID key generation script**

Create `scripts/generate-vapid-keys.sh`:

```bash
#!/usr/bin/env bash
# Generate VAPID key pair for Web Push notifications.
# Outputs base64url-encoded keys suitable for environment variables.
#
# Usage:
#   ./scripts/generate-vapid-keys.sh
#   ./scripts/generate-vapid-keys.sh >> .env
#
# Requires: openssl, base64

set -euo pipefail

# Generate EC P-256 private key
PRIVATE_PEM=$(openssl ecparam -genkey -name prime256v1 -noout 2>/dev/null)

# Extract raw private key (32 bytes) in base64url
PRIVATE_RAW=$(echo "$PRIVATE_PEM" | openssl ec -outform DER 2>/dev/null \
  | tail -c 32 | base64 | tr '+/' '-_' | tr -d '=')

# Extract raw public key (65 bytes, uncompressed) in base64url
PUBLIC_RAW=$(echo "$PRIVATE_PEM" | openssl ec -pubout -outform DER 2>/dev/null \
  | tail -c 65 | base64 | tr '+/' '-_' | tr -d '=')

echo "# VAPID Keys for Web Push (generated $(date -u +%Y-%m-%dT%H:%M:%SZ))"
echo "VAPID_PRIVATE_KEY=$PRIVATE_RAW"
echo "VAPID_PUBLIC_KEY=$PUBLIC_RAW"
echo "NEXT_PUBLIC_VAPID_PUBLIC_KEY=$PUBLIC_RAW"
```

- [ ] **Step 2: Make executable**

```bash
chmod +x /Users/bob.jansen/projects/dissipate/scripts/generate-vapid-keys.sh
```

- [ ] **Step 3: Test key generation**

```bash
cd /Users/bob.jansen/projects/dissipate
./scripts/generate-vapid-keys.sh
```

Expected: three environment variable lines printed with base64url-encoded keys.

- [ ] **Step 4: Commit**

```bash
git add scripts/generate-vapid-keys.sh
git commit -m "chore(scripts): add VAPID key pair generation script for Web Push"
```

---

## Task 18: Integration Verification

This task verifies the full stack works end-to-end.

- [ ] **Step 1: Generate VAPID keys and add to .env**

```bash
cd /Users/bob.jansen/projects/dissipate
./scripts/generate-vapid-keys.sh >> .env
```

- [ ] **Step 2: Run database migrations**

```bash
docker compose -f docker-compose.dev.yml run --rm migrate
```

Verify tables exist:

```bash
docker exec dissipate-postgres psql -U dissipate -d dissipate_dev -c "SELECT table_name FROM information_schema.tables WHERE table_name IN ('user_subscriptions', 'push_notification_log') ORDER BY 1;"
```

Expected:

```
 push_notification_log
 user_subscriptions
```

- [ ] **Step 3: Verify RabbitMQ queue exists**

```bash
curl -s -u dissipate_dev:dissipate_dev http://localhost:15672/api/queues/dissipate/ | python3 -c "import sys,json;[print(q['name']) for q in json.load(sys.stdin) if 'push' in q['name']]"
```

Expected:

```
q.alert.push
q.alert.push.dlq
q.push.deliver
q.push.deliver.dlq
```

- [ ] **Step 4: Build and start the push worker**

```bash
docker compose -f docker-compose.dev.yml build push-worker
docker compose -f docker-compose.dev.yml up -d push-worker
docker compose -f docker-compose.dev.yml logs push-worker --tail 20
```

Expected: logs show `push_worker_starting` followed by `push_worker_ready`.

- [ ] **Step 5: Verify API endpoints respond**

```bash
# Get a JWT token (adjust based on your auth flow)
# Then test the endpoints:
curl -s http://localhost:3000/v1/notifications/preferences \
  -H "Authorization: Bearer $TOKEN" | python3 -m json.tool

curl -s http://localhost:3000/v1/notifications/history \
  -H "Authorization: Bearer $TOKEN" | python3 -m json.tool
```

Expected: 200 responses with empty subscription/history arrays.

- [ ] **Step 6: Run all push worker tests**

```bash
cd /Users/bob.jansen/projects/dissipate/services/push-notification
pip install -e ".[dev]"
python -m pytest tests/ -v
```

Expected: all tests pass (models, web_push, extension_relay, worker).

- [ ] **Step 7: Final commit**

No code changes — this task is verification only.

---

## Summary

| Task      | Component                      | Files                 | Est. Time   |
| --------- | ------------------------------ | --------------------- | ----------- |
| 1         | RabbitMQ queue setup           | 1 modified            | 3 min       |
| 2         | user_subscriptions schema      | 2 created, 1 modified | 4 min       |
| 3         | push_notification_log schema   | 2 created, 1 modified | 3 min       |
| 4         | Push worker scaffolding        | 7 created             | 5 min       |
| 5         | Pydantic models + tests        | 2 created             | 5 min       |
| 6         | Database access layer          | 1 created             | 4 min       |
| 7         | Web Push delivery + tests      | 2 created             | 5 min       |
| 8         | Extension relay + tests        | 2 created             | 5 min       |
| 9         | Main worker + tests            | 2 created             | 5 min       |
| 10        | Docker Compose service         | 1 modified            | 3 min       |
| 11        | NestJS module + DTOs           | 4 created             | 4 min       |
| 12        | NestJS repository              | 1 created             | 5 min       |
| 13        | NestJS controller              | 1 created             | 4 min       |
| 14        | Register module in AppModule   | 1 modified            | 2 min       |
| 15        | Dashboard service worker       | 1 created             | 4 min       |
| 16        | Push subscription registration | 1 created             | 5 min       |
| 17        | VAPID key generation script    | 1 created             | 3 min       |
| 18        | Integration verification       | 0 (verification)      | 5 min       |
| **Total** |                                | **~30 files**         | **~74 min** |
