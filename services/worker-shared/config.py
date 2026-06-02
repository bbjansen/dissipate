# SPDX-License-Identifier: AGPL-3.0-only
"""Environment-based configuration for Python feature workers."""
from __future__ import annotations

import os
from urllib.parse import quote


def get_rabbitmq_url(service_name: str | None = None) -> str:
    """Return the AMQP URL for the running worker.

    Resolution order (first hit wins):

    1.  ``RABBITMQ_<SERVICE>_URL`` — fully-formed URL for the service.
        Use this when the credentials live in a single secret bound
        directly to the workload.
    2.  ``RABBITMQ_<SERVICE>_USER`` + ``RABBITMQ_<SERVICE>_PASSWORD``
        combined with the shared ``RABBITMQ_HOST``/``RABBITMQ_PORT``/
        ``RABBITMQ_VHOST`` envs.  Preferred: lets infra rotate a
        single secret per service without rebuilding URLs by hand.
    3.  ``RABBITMQ_URL`` — legacy god-mode credential, retained for
        the staged migration window.  Emitting a structured warning is
        the operator's responsibility; we cannot import structlog here
        without dragging logging into config bootstrap.
    4.  Local default — ``amqp://guest:guest@localhost:5672/dissipate``.

    ``service_name`` is the canonical worker identifier (e.g. ``graph``,
    ``deep_analysis``).  It maps to the ``RABBITMQ_<SERVICE>_*`` prefix
    using uppercase + underscores.
    """
    if service_name:
        key = service_name.upper().replace("-", "_")
        url_env = os.environ.get(f"RABBITMQ_{key}_URL")
        if url_env:
            return url_env
        user = os.environ.get(f"RABBITMQ_{key}_USER")
        password = os.environ.get(f"RABBITMQ_{key}_PASSWORD")
        if user and password:
            host = os.environ.get("RABBITMQ_HOST", "rabbitmq")
            port = os.environ.get("RABBITMQ_PORT", "5672")
            vhost = os.environ.get("RABBITMQ_VHOST", "dissipate")
            # urllib percent-encoding keeps passwords with special chars safe.
            return (
                f"amqp://{quote(user, safe='')}:{quote(password, safe='')}"
                f"@{host}:{port}/{quote(vhost, safe='')}"
            )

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
