# SPDX-License-Identifier: AGPL-3.0-only
"""Environment-based configuration for the Radar worker."""
from __future__ import annotations

import os


def get_rabbitmq_url() -> str:
    """Return the radar worker's per-service AMQP URL.

    Delegates to ``shared.config.get_rabbitmq_url`` so credentials
    follow the same per-service resolution as every other Python
    worker.  See the rabbitmq migration runbook in
    ``docs/security/RABBITMQ-USER-MIGRATION.md``.
    """
    from shared.config import get_rabbitmq_url as _scoped_url
    return _scoped_url("radar")


def get_database_url() -> str:
    return os.environ.get(
        "DATABASE_URL",
        "postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_dev",
    )


def get_redis_url() -> str:
    return os.environ.get("REDIS_URL", "redis://localhost:6379")


def get_prefetch_count() -> int:
    return int(os.environ.get("RADAR_PREFETCH_COUNT", "10"))


def get_dedup_window_seconds() -> int:
    """Deduplication window in seconds. Default: 1800 (30 minutes)."""
    return int(os.environ.get("RADAR_DEDUP_WINDOW_S", "1800"))


def get_poll_interval_seconds() -> int:
    """Polling interval for volume/sentiment detection. Default: 300 (5 minutes)."""
    return int(os.environ.get("RADAR_POLL_INTERVAL_S", "300"))


def get_volume_window_minutes() -> int:
    """Observation window for volume spike detection. Default: 15 minutes."""
    return int(os.environ.get("RADAR_VOLUME_WINDOW_MIN", "15"))


def get_sentiment_delta_threshold() -> float:
    """Minimum absolute sentiment delta to trigger an alert. Default: 0.3."""
    return float(os.environ.get("RADAR_SENTIMENT_DELTA", "0.3"))


def get_db_pool_min() -> int:
    return int(os.environ.get("DB_POOL_MIN", "2"))


def get_db_pool_max() -> int:
    return int(os.environ.get("DB_POOL_MAX", "10"))


# Queue names
CONSUME_QUEUE = "q.radar.evaluate"
PUBLISH_EXCHANGE = "push.deliver"

# Exchange for binding
ALERTS_EXCHANGE = "alerts.trigger"
