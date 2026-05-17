import asyncio
import pytest
import asyncpg
import os

DATABASE_URL = os.environ.get(
    "TEST_DATABASE_URL",
    "postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_test",
)


@pytest.fixture(scope="session")
def event_loop():
    loop = asyncio.new_event_loop()
    yield loop
    loop.close()


@pytest.fixture(scope="session")
async def db_pool():
    pool = await asyncpg.create_pool(DATABASE_URL, min_size=1, max_size=5)
    # Ensure service tables exist
    async with pool.acquire() as conn:
        await conn.execute("""
            CREATE TABLE IF NOT EXISTS cd_observations (
                id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                platform_author_id TEXT NOT NULL,
                text_hash   TEXT,
                observed_at TIMESTAMPTZ NOT NULL,
                platform    TEXT NOT NULL,
                trust_weight FLOAT NOT NULL DEFAULT 1.0,
                urls        TEXT[] DEFAULT '{}',
                reply_to_id TEXT,
                deleted_at  TIMESTAMPTZ
            )
        """)
        await conn.execute("""
            CREATE TABLE IF NOT EXISTS cd_campaigns (
                id                     UUID PRIMARY KEY,
                slug                   TEXT NOT NULL UNIQUE,
                state                  TEXT NOT NULL DEFAULT 'candidate',
                member_account_ids     TEXT[] DEFAULT '{}',
                member_count           INT NOT NULL DEFAULT 0,
                confidence_score       NUMERIC(5,4) NOT NULL DEFAULT 0,
                layer1_score           NUMERIC(5,4),
                layer2_score           NUMERIC(5,4),
                layer3_score           NUMERIC(5,4),
                confidence_structural  NUMERIC(5,4),
                confidence_temporal    NUMERIC(5,4),
                confidence_content     NUMERIC(5,4),
                confidence_behavioral  NUMERIC(5,4),
                coordination_types     TEXT[] DEFAULT '{}',
                platforms              TEXT[] DEFAULT '{}',
                signal_flags           JSONB DEFAULT '[]',
                detection_model_version TEXT NOT NULL,
                analyst_id             TEXT,
                weighted_vote_result   NUMERIC(5,4),
                panel_diversity_score  NUMERIC(5,4),
                first_seen             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                last_seen              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                state_changed_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
        """)
    yield pool
    await pool.close()
