# SPDX-License-Identifier: AGPL-3.0-only
"""Environment-based configuration for Python feature workers."""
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


def get_db_pool_min() -> int:
    return int(os.environ.get("DB_POOL_MIN", "2"))


def get_db_pool_max() -> int:
    return int(os.environ.get("DB_POOL_MAX", "10"))


# Graph worker settings
def get_co_timing_window_seconds() -> int:
    return int(os.environ.get("CO_TIMING_WINDOW_SECONDS", "30"))


def get_co_url_window_seconds() -> int:
    return int(os.environ.get("CO_URL_WINDOW_SECONDS", "3600"))


def get_co_hashtag_window_seconds() -> int:
    return int(os.environ.get("CO_HASHTAG_WINDOW_SECONDS", "3600"))


# Temporal worker settings
def get_temporal_history_limit() -> int:
    return int(os.environ.get("TEMPORAL_HISTORY_LIMIT", "200"))


def get_burst_threshold_count() -> int:
    return int(os.environ.get("BURST_THRESHOLD_COUNT", "5"))


def get_burst_window_seconds() -> int:
    return int(os.environ.get("BURST_WINDOW_SECONDS", "60"))
