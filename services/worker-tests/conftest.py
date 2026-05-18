# SPDX-License-Identifier: AGPL-3.0-only
"""Shared test fixtures for python-workers tests."""
from __future__ import annotations

import uuid
from unittest.mock import AsyncMock

import pytest


@pytest.fixture
def observation_id() -> str:
    return str(uuid.uuid4())


@pytest.fixture
def mock_pool() -> AsyncMock:
    """Return an AsyncMock that behaves like an asyncpg.Pool."""
    pool = AsyncMock()
    conn = AsyncMock()
    pool.acquire.return_value.__aenter__ = AsyncMock(return_value=conn)
    pool.acquire.return_value.__aexit__ = AsyncMock(return_value=False)
    return pool


@pytest.fixture
def mock_conn(mock_pool: AsyncMock) -> AsyncMock:
    """Return the mock connection from the mock pool."""
    return mock_pool.acquire.return_value.__aenter__.return_value
