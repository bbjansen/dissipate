import pytest
from datetime import datetime, timezone, timedelta
from campaign_detection.layer1.co_signals import detect_co_signals


@pytest.mark.asyncio
async def test_co_tweet_flag_on_identical_text_hash(db_pool):
    now = datetime.now(timezone.utc)
    async with db_pool.acquire() as conn:
        await conn.execute("DELETE FROM cd_observations WHERE text_hash = 'test-cotweet-hash'")
        for i in range(2):
            await conn.execute(
                """
                INSERT INTO cd_observations
                  (id, platform_author_id, text_hash, observed_at, platform, trust_weight)
                VALUES (gen_random_uuid(), $1, 'test-cotweet-hash', $2, 'twitter', 1.0)
                """,
                f"ct-author-{i}",
                now + timedelta(seconds=i),
            )

    flags = await detect_co_signals(db_pool, lookback_hours=1)
    co_tweet = [f for f in flags if f["type"] == "co_tweet"]
    assert len(co_tweet) >= 1


@pytest.mark.asyncio
async def test_co_link_flag_on_shared_url(db_pool):
    now = datetime.now(timezone.utc)
    shared_url = "https://example.com/shared-article"
    async with db_pool.acquire() as conn:
        await conn.execute(
            "DELETE FROM cd_observations WHERE urls @> ARRAY[$1]::text[]", shared_url
        )
        for i in range(3):
            await conn.execute(
                """
                INSERT INTO cd_observations
                  (id, platform_author_id, text_hash, observed_at, platform, trust_weight, urls)
                VALUES (gen_random_uuid(), $1, gen_random_uuid()::text, $2, 'twitter', 1.0, ARRAY[$3])
                """,
                f"cl-author-{i}",
                now + timedelta(minutes=i * 10),
                shared_url,
            )

    flags = await detect_co_signals(db_pool, lookback_hours=1)
    co_link = [f for f in flags if f["type"] == "co_link"]
    assert len(co_link) >= 1


@pytest.mark.asyncio
async def test_co_reply_flag_on_shared_reply_target(db_pool):
    now = datetime.now(timezone.utc)
    target_id = "target-post-12345"
    async with db_pool.acquire() as conn:
        await conn.execute(
            "DELETE FROM cd_observations WHERE reply_to_id = $1", target_id
        )
        for i in range(3):
            await conn.execute(
                """
                INSERT INTO cd_observations
                  (id, platform_author_id, text_hash, observed_at, platform, trust_weight, reply_to_id)
                VALUES (gen_random_uuid(), $1, gen_random_uuid()::text, $2, 'twitter', 1.0, $3)
                """,
                f"cr-author-{i}",
                now + timedelta(minutes=i * 2),
                target_id,
            )

    flags = await detect_co_signals(db_pool, lookback_hours=1)
    co_reply = [f for f in flags if f["type"] == "co_reply"]
    assert len(co_reply) >= 1
