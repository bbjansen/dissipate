import pytest
from campaign_detection.db import create_pool
import os

DATABASE_URL = os.environ.get(
    "TEST_DATABASE_URL",
    "postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_test",
)


@pytest.mark.asyncio
async def test_db_pool_creates():
    pool = await create_pool(DATABASE_URL)
    assert pool is not None
    await pool.close()
