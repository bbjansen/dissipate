import pytest
from campaign_detection.config import SimilarityConfig, load_similarity_config


@pytest.mark.asyncio
async def test_load_config_returns_defaults_when_table_empty(db_pool):
    async with db_pool.acquire() as conn:
        await conn.execute("DELETE FROM cd_config WHERE key LIKE 'similarity.%'")

    config = await load_similarity_config(db_pool)
    assert isinstance(config, SimilarityConfig)
    assert config.text_detection_threshold == 0.6
    assert config.hashtag_variant_threshold == 0.8
    assert config.min_text_length == 30
    assert config.min_authors == 3


@pytest.mark.asyncio
async def test_load_config_reads_custom_values(db_pool):
    async with db_pool.acquire() as conn:
        await conn.execute("""
            INSERT INTO cd_config (key, value) VALUES
                ('similarity.text_detection_threshold', '0.7'),
                ('similarity.min_authors', '5')
            ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
        """)

    config = await load_similarity_config(db_pool)
    assert config.text_detection_threshold == 0.7
    assert config.min_authors == 5
    # Others remain default
    assert config.hashtag_variant_threshold == 0.8
