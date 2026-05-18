import pytest
from datetime import datetime, timezone, timedelta
from campaign_detection.config import SimilarityConfig
from campaign_detection.layer1.similarity import (
    detect_co_text_paraphrase,
    detect_co_hashtag_variant,
)


@pytest.mark.asyncio
async def test_co_text_paraphrase_fires_on_similar_text(db_pool):
    """3 authors posting similar text within 1 hour should produce a flag."""
    now = datetime.now(timezone.utc)
    config = SimilarityConfig(text_detection_threshold=0.5, min_authors=3)

    async with db_pool.acquire() as conn:
        await conn.execute("DELETE FROM cd_observations WHERE platform_author_id LIKE 'sim-author-%'")
        # Author 0: "The government is hiding the truth about the economy crash"
        # Author 1: "The government is hiding the truth about the economy crisis"  (1 word different)
        # Author 2: "The government is hiding the truth about the economic crash"  (1 word different)
        texts = [
            "The government is hiding the truth about the economy crash and inflation",
            "The government is hiding the truth about the economy crisis and inflation",
            "The government is hiding the truth about the economic crash and inflation",
        ]
        for i, text in enumerate(texts):
            await conn.execute(
                """
                INSERT INTO cd_observations
                  (id, platform_author_id, text_hash, text_excerpt, observed_at, platform, trust_weight)
                VALUES (gen_random_uuid(), $1, gen_random_uuid()::text, $2, $3, 'x_twitter', 1.0)
                """,
                f"sim-author-{i}",
                text,
                now + timedelta(seconds=i * 10),
            )

    flags = await detect_co_text_paraphrase(
        db_pool, config, platform="x_twitter", window_start=now - timedelta(hours=1),
    )
    assert len(flags) >= 1
    flag = flags[0]
    assert flag["type"] == "co_text_paraphrase"
    assert flag["confidence"] > 0
    assert len(flag["peer_ids"]) >= 3


@pytest.mark.asyncio
async def test_co_text_paraphrase_ignores_short_text(db_pool):
    """Text shorter than min_text_length should not trigger."""
    now = datetime.now(timezone.utc)
    config = SimilarityConfig(text_detection_threshold=0.5, min_text_length=30, min_authors=2)

    async with db_pool.acquire() as conn:
        await conn.execute("DELETE FROM cd_observations WHERE platform_author_id LIKE 'short-author-%'")
        for i in range(3):
            await conn.execute(
                """
                INSERT INTO cd_observations
                  (id, platform_author_id, text_hash, text_excerpt, observed_at, platform, trust_weight)
                VALUES (gen_random_uuid(), $1, gen_random_uuid()::text, $2, $3, 'x_twitter', 1.0)
                """,
                f"short-author-{i}",
                "hello world",  # 11 chars — below threshold
                now + timedelta(seconds=i),
            )

    flags = await detect_co_text_paraphrase(
        db_pool, config, platform="x_twitter", window_start=now - timedelta(hours=1),
    )
    assert len(flags) == 0


@pytest.mark.asyncio
async def test_co_text_paraphrase_below_threshold(db_pool):
    """Completely different texts should not trigger."""
    now = datetime.now(timezone.utc)
    config = SimilarityConfig(text_detection_threshold=0.6, min_authors=2)

    async with db_pool.acquire() as conn:
        await conn.execute("DELETE FROM cd_observations WHERE platform_author_id LIKE 'diff-author-%'")
        texts = [
            "Cryptocurrency markets are surging today after the federal reserve announcement",
            "My cat knocked over the plant again this morning and made a huge mess everywhere",
            "The weather in Amsterdam is beautiful this spring with sunny clear blue skies",
        ]
        for i, text in enumerate(texts):
            await conn.execute(
                """
                INSERT INTO cd_observations
                  (id, platform_author_id, text_hash, text_excerpt, observed_at, platform, trust_weight)
                VALUES (gen_random_uuid(), $1, gen_random_uuid()::text, $2, $3, 'x_twitter', 1.0)
                """,
                f"diff-author-{i}",
                text,
                now + timedelta(seconds=i),
            )

    flags = await detect_co_text_paraphrase(
        db_pool, config, platform="x_twitter", window_start=now - timedelta(hours=1),
    )
    assert len(flags) == 0


@pytest.mark.asyncio
async def test_co_hashtag_variant_fires_on_typo_hashtags(db_pool):
    """Similar hashtags from 3+ authors should produce a flag."""
    now = datetime.now(timezone.utc)
    config = SimilarityConfig(hashtag_variant_threshold=0.7, min_authors=3)

    async with db_pool.acquire() as conn:
        await conn.execute("DELETE FROM cd_observations WHERE platform_author_id LIKE 'htag-author-%'")
        hashtag_sets = [
            ["ElectionFraud", "StopTheSteal"],
            ["ElectionFraud", "StopTheSteel"],  # typo variant of StopTheSteal
            ["ElectionFraudl", "StopTheSteal"],  # typo variant of ElectionFraud
        ]
        for i, tags in enumerate(hashtag_sets):
            await conn.execute(
                """
                INSERT INTO cd_observations
                  (id, platform_author_id, text_hash, observed_at, platform, trust_weight, hashtags)
                VALUES (gen_random_uuid(), $1, gen_random_uuid()::text, $2, 'x_twitter', 1.0, $3)
                """,
                f"htag-author-{i}",
                now + timedelta(seconds=i * 10),
                tags,
            )

    flags = await detect_co_hashtag_variant(
        db_pool, config, platform="x_twitter", window_start=now - timedelta(hours=1),
    )
    assert len(flags) >= 1
    flag = flags[0]
    assert flag["type"] == "co_hashtag_variant"
    assert flag["confidence"] == 0.5


@pytest.mark.asyncio
async def test_co_hashtag_variant_ignores_exact_matches(db_pool):
    """Identical hashtags should not trigger variant detection (co_tweet handles those)."""
    now = datetime.now(timezone.utc)
    config = SimilarityConfig(hashtag_variant_threshold=0.8, min_authors=3)

    async with db_pool.acquire() as conn:
        await conn.execute("DELETE FROM cd_observations WHERE platform_author_id LIKE 'exact-htag-%'")
        for i in range(3):
            await conn.execute(
                """
                INSERT INTO cd_observations
                  (id, platform_author_id, text_hash, observed_at, platform, trust_weight, hashtags)
                VALUES (gen_random_uuid(), $1, gen_random_uuid()::text, $2, 'x_twitter', 1.0, $3)
                """,
                f"exact-htag-{i}",
                now + timedelta(seconds=i),
                ["ExactSameTag"],
            )

    flags = await detect_co_hashtag_variant(
        db_pool, config, platform="x_twitter", window_start=now - timedelta(hours=1),
    )
    # Exact matches produce similarity=1.0 but the query excludes h1.tag = h2.tag
    # So identical hashtags from different authors should NOT fire this signal
    assert len(flags) == 0
