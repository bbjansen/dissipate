# SPDX-License-Identifier: AGPL-3.0-only
"""Asyncpg pool creation — reuses the pattern from campaign-detection."""
from __future__ import annotations

import asyncpg

from shared.config import get_db_pool_max, get_db_pool_min


async def create_pool(
    dsn: str,
    *,
    min_size: int | None = None,
    max_size: int | None = None,
) -> asyncpg.Pool:
    return await asyncpg.create_pool(
        dsn,
        min_size=min_size or get_db_pool_min(),
        max_size=max_size or get_db_pool_max(),
    )
