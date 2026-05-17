import pytest
import time
from datetime import datetime, timezone, timedelta
from campaign_detection.layer1.temporal import detect_temporal_co_action


@pytest.mark.asyncio
async def test_returns_flag_when_3_authors_within_30s(db_pool):
    bucket_start_epoch = int(time.time()); bucket_start_epoch = bucket_start_epoch - (bucket_start_epoch % 30)
    bucket_start = datetime.fromtimestamp(bucket_start_epoch, tz=timezone.utc)
    # Seed three observations within 30 s of each other
    async with db_pool.acquire() as conn:
        await conn.execute("DELETE FROM cd_observations WHERE text_hash = 'test-co-action-hash'")
        for i in range(3):
            await conn.execute(
                """
                INSERT INTO cd_observations
                  (id, platform_author_id, text_hash, observed_at, platform, trust_weight)
                VALUES (gen_random_uuid(), $1, 'test-co-action-hash', $2, 'twitter', 1.0)
                """,
                f"author-{i}",
                bucket_start + timedelta(seconds=i * 5),
            )

    flags = await detect_temporal_co_action(
        db_pool,
        observation_id=None,
        window_seconds=30,
        min_authors=3,
    )

    assert any(f["type"] == "temporal_co_action" for f in flags)
    flag = next(f for f in flags if f["type"] == "temporal_co_action")
    assert len(flag["peer_ids"]) >= 3


@pytest.mark.asyncio
async def test_no_flag_when_fewer_than_3_authors(db_pool):
    now = datetime.now(timezone.utc)
    async with db_pool.acquire() as conn:
        await conn.execute("DELETE FROM cd_observations WHERE text_hash = 'test-sparse-hash'")
        for i in range(2):
            await conn.execute(
                """
                INSERT INTO cd_observations
                  (id, platform_author_id, text_hash, observed_at, platform, trust_weight)
                VALUES (gen_random_uuid(), $1, 'test-sparse-hash', $2, 'twitter', 1.0)
                """,
                f"sparse-author-{i}",
                now + timedelta(seconds=i * 5),
            )

    flags = await detect_temporal_co_action(db_pool, observation_id=None, window_seconds=30, min_authors=3)
    co_action_flags = [f for f in flags if f["type"] == "temporal_co_action" and "sparse-author" in str(f.get("peer_ids", []))]
    assert len(co_action_flags) == 0
