# SPDX-License-Identifier: AGPL-3.0-only
"""Environment-based configuration for the Shield worker."""
from __future__ import annotations

import os


def get_rabbitmq_url() -> str:
    """Return the shield worker's per-service AMQP URL.

    Delegates to ``shared.config.get_rabbitmq_url`` so the resolution
    order matches every other Python worker (``RABBITMQ_SHIELD_URL`` →
    ``RABBITMQ_SHIELD_USER``/``PASSWORD`` → legacy ``RABBITMQ_URL``).
    """
    from shared.config import get_rabbitmq_url as _scoped_url
    return _scoped_url("shield")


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
