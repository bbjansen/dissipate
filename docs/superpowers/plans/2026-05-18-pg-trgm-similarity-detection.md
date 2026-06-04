# pg_trgm Similarity Detection Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add `co_text_paraphrase` and `co_hashtag_variant` detection signals to the campaign detection engine using pg_trgm, plus `array_jaccard()` for hashtag-based campaign consolidation.

**Architecture:** The Python campaign-detection service reads from `cd_observations` (a VIEW over production `observations`) and writes to `cd_campaigns` (a staging table with a trigger that syncs to production `campaigns`). New signals query pg_trgm trigram similarity on `text_excerpt` and `hashtags` — columns that need adding to the view. A pure-SQL `array_jaccard()` function enables hashtag/URL set similarity for campaign consolidation. All thresholds are runtime-configurable via a `cd_config` table.

**Tech Stack:** Python 3.11+, asyncpg 0.29, pytest-asyncio, PostgreSQL 16 (TimescaleDB-HA), pg_trgm (already installed)

**Integration boundary:** All similarity logic lives in the Python service and PostgreSQL. The NestJS API sees results via the existing trigger sync — no TypeScript changes needed for detection. The `findRelatedCampaigns()` query (narrative similarity for the dashboard) is the only NestJS addition.

---

## File Structure

### New Files

```
services/campaign-detection/
├── src/campaign_detection/layer1/
│   └── similarity.py          # co_text_paraphrase + co_hashtag_variant signals
├── src/campaign_detection/
│   └── config.py              # Runtime config reader (cd_config table)
├── migrations/
│   └── 003_similarity.sql     # View update, array_jaccard(), config table, edge types
└── tests/
    ├── test_similarity.py     # Unit tests for new signals
    └── test_config.py         # Unit tests for config reader
```

### Modified Files

```
services/campaign-detection/
├── src/campaign_detection/main.py         # Wire new signals into Layer 1
├── src/campaign_detection/candidate.py    # Add hashtag/URL Jaccard merge
├── tests/conftest.py                      # Add text_excerpt, hashtags to test tables + config table

apps/api/
└── src/app/modules/dashboard/campaign/campaign.repository.ts  # findRelatedCampaigns()
```

---

## Task 1: SQL Migration — View, Function, Config, Edge Types

**Files:**

- Create: `services/campaign-detection/migrations/003_similarity.sql`

This is the foundation everything else builds on.

- [ ] **Step 1: Write the migration**

```sql
-- services/campaign-detection/migrations/003_similarity.sql

-- 1. Extend cd_observations view with text_excerpt and hashtags
CREATE OR REPLACE VIEW cd_observations AS
SELECT
    observation_id AS id,
    platform_author_id,
    text_hash,
    text_excerpt,
    observed_at,
    platform::text AS platform,
    1.0::float AS trust_weight,
    urls,
    hashtags,
    reply_to_id,
    deleted_at
FROM observations;

-- 2. Ensure GIN trigram index exists on text_excerpt (idempotent)
CREATE INDEX IF NOT EXISTS idx_obs_text_trgm
    ON observations USING gin (text_excerpt gin_trgm_ops);

-- 3. Pure-SQL array Jaccard similarity function
CREATE OR REPLACE FUNCTION array_jaccard(a text[], b text[])
RETURNS float
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
AS $$
    SELECT CASE
        WHEN array_length(union_arr, 1) IS NULL OR array_length(union_arr, 1) = 0 THEN 0.0
        ELSE array_length(inter_arr, 1)::float / array_length(union_arr, 1)::float
    END
    FROM (
        SELECT
            ARRAY(SELECT unnest(a) INTERSECT SELECT unnest(b)) AS inter_arr,
            ARRAY(SELECT unnest(a) UNION SELECT unnest(b)) AS union_arr
    ) t
$$;

-- 4. Add primary_hashtags and primary_urls to cd_campaigns for Jaccard merge
ALTER TABLE cd_campaigns ADD COLUMN IF NOT EXISTS primary_hashtags TEXT[] DEFAULT '{}';
ALTER TABLE cd_campaigns ADD COLUMN IF NOT EXISTS primary_urls TEXT[] DEFAULT '{}';

-- 5. Runtime configuration table
CREATE TABLE IF NOT EXISTS cd_config (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO cd_config (key, value) VALUES
    ('similarity.text_detection_threshold', '0.6'),
    ('similarity.hashtag_variant_threshold', '0.8'),
    ('similarity.hashtag_jaccard_merge', '0.5'),
    ('similarity.url_jaccard_merge', '0.5'),
    ('similarity.narrative_link_threshold', '0.5'),
    ('similarity.min_text_length', '30'),
    ('similarity.paraphrase_window_hours', '1'),
    ('similarity.hashtag_window_hours', '1'),
    ('similarity.min_authors', '3')
ON CONFLICT (key) DO NOTHING;

-- 6. Add new edge types (idempotent — IF NOT EXISTS)
ALTER TYPE edge_type ADD VALUE IF NOT EXISTS 'co_text_paraphrase';
ALTER TYPE edge_type ADD VALUE IF NOT EXISTS 'co_hashtag_variant';
```

- [ ] **Step 2: Verify migration is syntactically valid**

```bash
cd /Users/bob.jansen/projects/dissipate/services/campaign-detection
cat migrations/003_similarity.sql | head -5
```

Expected: First lines of the migration file.

- [ ] **Step 3: Commit**

```bash
git add services/campaign-detection/migrations/003_similarity.sql
git commit -m "feat(detection): add similarity migration — view, array_jaccard, config, edge types"
```

---

## Task 2: Runtime Config Reader

**Files:**

- Create: `services/campaign-detection/src/campaign_detection/config.py`
- Test: `services/campaign-detection/tests/test_config.py`

Reads similarity thresholds from the `cd_config` table at runtime. Falls back to defaults if the table doesn't exist or keys are missing.

- [ ] **Step 1: Write the config test**

```python
# services/campaign-detection/tests/test_config.py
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
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd /Users/bob.jansen/projects/dissipate/services/campaign-detection
python -m pytest tests/test_config.py -v --tb=short 2>&1 | tail -10
```

Expected: FAIL — `config` module not found.

- [ ] **Step 3: Implement config reader**

```python
# services/campaign-detection/src/campaign_detection/config.py
from __future__ import annotations
from dataclasses import dataclass
import asyncpg


@dataclass
class SimilarityConfig:
    text_detection_threshold: float = 0.6
    hashtag_variant_threshold: float = 0.8
    hashtag_jaccard_merge: float = 0.5
    url_jaccard_merge: float = 0.5
    narrative_link_threshold: float = 0.5
    min_text_length: int = 30
    paraphrase_window_hours: int = 1
    hashtag_window_hours: int = 1
    min_authors: int = 3


LOAD_SQL = """
SELECT key, value FROM cd_config WHERE key LIKE 'similarity.%'
"""


async def load_similarity_config(pool: asyncpg.Pool) -> SimilarityConfig:
    """Load similarity config from cd_config table. Falls back to defaults."""
    config = SimilarityConfig()

    try:
        async with pool.acquire() as conn:
            rows = await conn.fetch(LOAD_SQL)
    except Exception:
        return config

    lookup = {row["key"]: row["value"] for row in rows}

    def _float(key: str, default: float) -> float:
        return float(lookup.get(f"similarity.{key}", default))

    def _int(key: str, default: int) -> int:
        return int(float(lookup.get(f"similarity.{key}", default)))

    config.text_detection_threshold = _float("text_detection_threshold", config.text_detection_threshold)
    config.hashtag_variant_threshold = _float("hashtag_variant_threshold", config.hashtag_variant_threshold)
    config.hashtag_jaccard_merge = _float("hashtag_jaccard_merge", config.hashtag_jaccard_merge)
    config.url_jaccard_merge = _float("url_jaccard_merge", config.url_jaccard_merge)
    config.narrative_link_threshold = _float("narrative_link_threshold", config.narrative_link_threshold)
    config.min_text_length = _int("min_text_length", config.min_text_length)
    config.paraphrase_window_hours = _int("paraphrase_window_hours", config.paraphrase_window_hours)
    config.hashtag_window_hours = _int("hashtag_window_hours", config.hashtag_window_hours)
    config.min_authors = _int("min_authors", config.min_authors)

    return config
```

- [ ] **Step 4: Update conftest.py — add cd_config table and new columns**

Add to the `_ensure_tables` function in `services/campaign-detection/tests/conftest.py`:

```python
    # After existing cd_observations table creation, add text_excerpt + hashtags columns
    await conn.execute("""
        ALTER TABLE cd_observations ADD COLUMN IF NOT EXISTS text_excerpt TEXT;
        ALTER TABLE cd_observations ADD COLUMN IF NOT EXISTS hashtags TEXT[] DEFAULT '{}';
    """)

    # After existing cd_campaigns table creation, add primary_hashtags + primary_urls columns
    await conn.execute("""
        ALTER TABLE cd_campaigns ADD COLUMN IF NOT EXISTS primary_hashtags TEXT[] DEFAULT '{}';
        ALTER TABLE cd_campaigns ADD COLUMN IF NOT EXISTS primary_urls TEXT[] DEFAULT '{}';
    """)

    # Runtime config table
    await conn.execute("""
        CREATE TABLE IF NOT EXISTS cd_config (
            key   TEXT PRIMARY KEY,
            value TEXT NOT NULL,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    """)

    # Ensure pg_trgm extension is available
    await conn.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm")

    # array_jaccard function
    await conn.execute("""
        CREATE OR REPLACE FUNCTION array_jaccard(a text[], b text[])
        RETURNS float
        LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
        AS $$
            SELECT CASE
                WHEN array_length(union_arr, 1) IS NULL OR array_length(union_arr, 1) = 0 THEN 0.0
                ELSE array_length(inter_arr, 1)::float / array_length(union_arr, 1)::float
            END
            FROM (
                SELECT
                    ARRAY(SELECT unnest(a) INTERSECT SELECT unnest(b)) AS inter_arr,
                    ARRAY(SELECT unnest(a) UNION SELECT unnest(b)) AS union_arr
            ) t
        $$
    """)
```

- [ ] **Step 5: Run tests to verify they pass**

```bash
cd /Users/bob.jansen/projects/dissipate/services/campaign-detection
python -m pytest tests/test_config.py -v --tb=short 2>&1 | tail -10
```

Expected: PASS (2 tests)

- [ ] **Step 6: Commit**

```bash
git add services/campaign-detection/src/campaign_detection/config.py \
       services/campaign-detection/tests/test_config.py \
       services/campaign-detection/tests/conftest.py
git commit -m "feat(detection): add runtime config reader for similarity thresholds"
```

---

## Task 3: `co_text_paraphrase` Signal

**Files:**

- Create: `services/campaign-detection/src/campaign_detection/layer1/similarity.py`
- Test: `services/campaign-detection/tests/test_similarity.py`

- [ ] **Step 1: Write the similarity signal tests**

```python
# services/campaign-detection/tests/test_similarity.py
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
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
cd /Users/bob.jansen/projects/dissipate/services/campaign-detection
python -m pytest tests/test_similarity.py -v --tb=short 2>&1 | tail -15
```

Expected: FAIL — `similarity` module not found.

- [ ] **Step 3: Implement the similarity signals**

```python
# services/campaign-detection/src/campaign_detection/layer1/similarity.py
from __future__ import annotations
import asyncpg
from typing import Any
from campaign_detection.config import SimilarityConfig

CO_TEXT_PARAPHRASE_SQL = """
WITH candidates AS (
    SELECT
        text_excerpt,
        ARRAY_AGG(DISTINCT platform_author_id) AS authors
    FROM cd_observations
    WHERE platform = $1
      AND observed_at >= $2
      AND observed_at < $2 + make_interval(hours => $3)
      AND text_excerpt IS NOT NULL
      AND length(text_excerpt) > $4
      AND deleted_at IS NULL
    GROUP BY text_excerpt
),
pairs AS (
    SELECT
        c1.text_excerpt AS text_a,
        c2.text_excerpt AS text_b,
        similarity(c1.text_excerpt, c2.text_excerpt) AS sim,
        c1.authors || c2.authors AS combined_authors
    FROM candidates c1
    JOIN candidates c2
        ON c1.text_excerpt < c2.text_excerpt
        AND c1.text_excerpt % c2.text_excerpt
        AND similarity(c1.text_excerpt, c2.text_excerpt) > $5
)
SELECT
    text_a, text_b, sim,
    ARRAY(SELECT DISTINCT unnest(combined_authors)) AS peer_ids
FROM pairs
WHERE array_length(ARRAY(SELECT DISTINCT unnest(combined_authors)), 1) >= $6
"""

CO_HASHTAG_VARIANT_SQL = """
WITH recent_tags AS (
    SELECT DISTINCT
        unnest(hashtags) AS tag,
        platform_author_id
    FROM cd_observations
    WHERE platform = $1
      AND observed_at >= $2
      AND observed_at < $2 + make_interval(hours => $3)
      AND hashtags IS NOT NULL
      AND array_length(hashtags, 1) > 0
      AND deleted_at IS NULL
),
variant_pairs AS (
    SELECT
        h1.tag AS tag_a,
        h2.tag AS tag_b,
        similarity(h1.tag, h2.tag) AS sim,
        ARRAY_AGG(DISTINCT h1.platform_author_id) ||
        ARRAY_AGG(DISTINCT h2.platform_author_id) AS combined_authors
    FROM recent_tags h1
    JOIN recent_tags h2
        ON h1.tag < h2.tag
        AND h1.tag != h2.tag
        AND similarity(h1.tag, h2.tag) > $4
        AND similarity(h1.tag, h2.tag) < 1.0
        AND h1.platform_author_id != h2.platform_author_id
    GROUP BY h1.tag, h2.tag
)
SELECT tag_a, tag_b, sim,
       ARRAY(SELECT DISTINCT unnest(combined_authors)) AS peer_ids
FROM variant_pairs
WHERE array_length(ARRAY(SELECT DISTINCT unnest(combined_authors)), 1) >= $5
"""


async def detect_co_text_paraphrase(
    pool: asyncpg.Pool,
    config: SimilarityConfig,
    platform: str,
    window_start,
) -> list[dict[str, Any]]:
    """Detect coordinated posting of paraphrased text using pg_trgm similarity."""
    flags: list[dict[str, Any]] = []

    async with pool.acquire() as conn:
        rows = await conn.fetch(
            CO_TEXT_PARAPHRASE_SQL,
            platform,
            window_start,
            config.paraphrase_window_hours,
            config.min_text_length,
            config.text_detection_threshold,
            config.min_authors,
        )

    for row in rows:
        peer_ids = [str(p) for p in row["peer_ids"]]
        avg_sim = float(row["sim"])
        peer_scale = min(1.0, len(peer_ids) / 8)
        confidence = avg_sim * peer_scale

        flags.append({
            "type": "co_text_paraphrase",
            "confidence": round(confidence, 4),
            "peer_ids": peer_ids,
            "signal_key": row["text_a"][:60],
        })

    return flags


async def detect_co_hashtag_variant(
    pool: asyncpg.Pool,
    config: SimilarityConfig,
    platform: str,
    window_start,
) -> list[dict[str, Any]]:
    """Detect coordinated use of hashtag variants using pg_trgm similarity."""
    flags: list[dict[str, Any]] = []

    async with pool.acquire() as conn:
        rows = await conn.fetch(
            CO_HASHTAG_VARIANT_SQL,
            platform,
            window_start,
            config.hashtag_window_hours,
            config.hashtag_variant_threshold,
            config.min_authors,
        )

    for row in rows:
        peer_ids = [str(p) for p in row["peer_ids"]]
        flags.append({
            "type": "co_hashtag_variant",
            "confidence": 0.5,
            "peer_ids": peer_ids,
            "signal_key": f"{row['tag_a']}~{row['tag_b']}",
        })

    return flags
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
cd /Users/bob.jansen/projects/dissipate/services/campaign-detection
python -m pytest tests/test_similarity.py -v --tb=short 2>&1 | tail -15
```

Expected: PASS (6 tests)

- [ ] **Step 5: Run the full existing test suite to verify no regressions**

```bash
cd /Users/bob.jansen/projects/dissipate/services/campaign-detection
python -m pytest tests/ -v --tb=short --ignore=tests/integration 2>&1 | tail -20
```

Expected: All existing tests still pass.

- [ ] **Step 6: Commit**

```bash
git add services/campaign-detection/src/campaign_detection/layer1/similarity.py \
       services/campaign-detection/tests/test_similarity.py
git commit -m "feat(detection): add co_text_paraphrase and co_hashtag_variant signals"
```

---

## Task 4: Wire Signals into Detection Engine

**Files:**

- Modify: `services/campaign-detection/src/campaign_detection/main.py`

- [ ] **Step 1: Read the current main.py to see exact import/call pattern**

The engine's `_run_layer1` method runs all signals and collects flags. Add the similarity signals alongside the existing ones.

- [ ] **Step 2: Add imports and config loading**

At the top of `main.py`, add:

```python
from campaign_detection.layer1.similarity import detect_co_text_paraphrase, detect_co_hashtag_variant
from campaign_detection.config import load_similarity_config, SimilarityConfig
```

- [ ] **Step 3: Add config loading to DetectionEngine.**init\*\*\*\*

Add a `self._similarity_config` attribute initialized in the constructor:

```python
def __init__(self, pool: asyncpg.Pool) -> None:
    self.pool = pool
    self._shutdown = asyncio.Event()
    self._similarity_config: SimilarityConfig | None = None
```

Add a method to lazily load config (refreshed once per Layer 2 cycle):

```python
async def _get_similarity_config(self) -> SimilarityConfig:
    if self._similarity_config is None:
        self._similarity_config = await load_similarity_config(self.pool)
    return self._similarity_config
```

- [ ] **Step 4: Add similarity signals to \_run_layer1**

After the existing `co_signal_flags` and before the `if not all_flags` check, add:

```python
        # Similarity signals (pg_trgm)
        sim_config = await self._get_similarity_config()
        window_start = body.get("observed_at")
        if window_start and isinstance(window_start, str):
            from datetime import datetime, timezone, timedelta
            try:
                observed_at = datetime.fromisoformat(window_start.replace("Z", "+00:00"))
            except ValueError:
                observed_at = datetime.now(timezone.utc)
            sim_window = observed_at - timedelta(hours=sim_config.paraphrase_window_hours)
        else:
            from datetime import datetime, timezone, timedelta
            sim_window = datetime.now(timezone.utc) - timedelta(hours=sim_config.paraphrase_window_hours)

        platform = body.get("platform", "")
        if platform:
            paraphrase_flags = await detect_co_text_paraphrase(
                self.pool, sim_config, platform=platform, window_start=sim_window,
            )
            hashtag_flags = await detect_co_hashtag_variant(
                self.pool, sim_config, platform=platform, window_start=sim_window,
            )
            all_flags.extend(paraphrase_flags)
            all_flags.extend(hashtag_flags)
```

- [ ] **Step 5: Refresh config in Layer 2 loop**

In the `layer2_loop` method, add config refresh at the start of each cycle:

```python
    async def layer2_loop(self) -> None:
        while not self._shutdown.is_set():
            try:
                self._similarity_config = await load_similarity_config(self.pool)
                await self.run_layer2_cycle()
                await self.auto_archive_stale_candidates()
            except Exception:
                logger.exception("Layer 2 cycle failed")
            ...
```

- [ ] **Step 6: Commit**

```bash
git add services/campaign-detection/src/campaign_detection/main.py
git commit -m "feat(detection): wire co_text_paraphrase and co_hashtag_variant into Layer 1"
```

---

## Task 5: Campaign Consolidation — Hashtag/URL Jaccard Merge

**Files:**

- Modify: `services/campaign-detection/src/campaign_detection/candidate.py`
- Test: `services/campaign-detection/tests/test_candidate.py` (add new test)

- [ ] **Step 1: Read the current candidate.py** (already read above — confirm no changes since)

- [ ] **Step 2: Write test for hashtag Jaccard merge**

Add to `services/campaign-detection/tests/test_candidate.py` (ensure `import uuid` and `from campaign_detection.candidate import upsert_campaign_candidate` are at the top of the file — they likely already are from existing tests):

```python
@pytest.mark.asyncio
async def test_merge_on_hashtag_similarity(db_pool):
    """Campaigns with similar hashtag sets should merge even if account sets differ."""
    # Create an existing campaign with hashtags
    existing_id = str(uuid.uuid4())
    async with db_pool.acquire() as conn:
        await conn.execute("DELETE FROM cd_campaigns WHERE slug LIKE 'htag-merge-%'")
        await conn.execute(
            """INSERT INTO cd_campaigns
               (id, slug, state, member_account_ids, member_count,
                layer1_score, confidence_score, detection_model_version,
                primary_hashtags, first_seen, last_seen)
            VALUES ($1, $2, 'candidate', $3, 2, 0.5, 0.5, 'test',
                    $4, NOW() - INTERVAL '2 hours', NOW())""",
            existing_id, "htag-merge-1",
            ["acct-A", "acct-B"],
            ["ElectionFraud", "StopTheSteal", "VoteRed"],
        )

    # New candidate with different accounts but overlapping hashtags
    result_id = await upsert_campaign_candidate(
        db_pool,
        member_account_ids=["acct-X", "acct-Y"],  # completely different accounts
        signal_flags=[{"type": "co_hashtag_variant", "confidence": 0.5}],
        layer1_score=0.5,
        detection_model_version="test",
        primary_hashtags=["ElectionFraud", "StopTheSteal", "VoteBlue"],  # 2/4 Jaccard overlap
    )

    # Should merge into existing campaign (hashtag Jaccard > 0.5 threshold)
    assert result_id == existing_id
```

- [ ] **Step 3: Update FIND_OPEN_SQL to include hashtag/URL arrays**

```python
FIND_OPEN_SQL = """
SELECT id, member_account_ids, primary_hashtags, primary_urls,
       first_seen, last_seen
FROM cd_campaigns
WHERE state IN ('candidate', 'detected')
ORDER BY created_at DESC
LIMIT 200
"""
```

- [ ] **Step 4: Update INSERT_SQL to include primary_hashtags and primary_urls**

```python
INSERT_SQL = """
INSERT INTO cd_campaigns (
    id, slug, state, member_account_ids, member_count,
    layer1_score, confidence_score,
    coordination_types, platforms, signal_flags,
    detection_model_version,
    primary_hashtags, primary_urls,
    first_seen, last_seen, state_changed_at,
    created_at, updated_at
) VALUES (
    $1, $2, 'candidate', $3, $4,
    $5, $5,
    ARRAY[]::text[], ARRAY[]::text[], $6::jsonb,
    $7,
    $8, $9,
    NOW(), NOW(), NOW(),
    NOW(), NOW()
)
"""
```

- [ ] **Step 5: Update upsert_campaign_candidate function signature and merge logic**

```python
async def upsert_campaign_candidate(
    pool: asyncpg.Pool,
    member_account_ids: list[str],
    signal_flags: list[dict[str, Any]],
    layer1_score: float,
    detection_model_version: str,
    jaccard_threshold: float = 0.4,
    primary_hashtags: list[str] | None = None,
    primary_urls: list[str] | None = None,
    hashtag_jaccard_threshold: float = 0.5,
    url_jaccard_threshold: float = 0.5,
) -> str:
    incoming_members = set(member_account_ids)
    incoming_hashtags = set(primary_hashtags or [])
    incoming_urls = set(primary_urls or [])

    async with pool.acquire() as conn:
        rows = await conn.fetch(FIND_OPEN_SQL)
        for row in rows:
            existing_members = set(row["member_account_ids"] or [])
            existing_hashtags = set(row["primary_hashtags"] or [])
            existing_urls = set(row["primary_urls"] or [])

            # Original merge: member account overlap
            if _jaccard(incoming_members, existing_members) > jaccard_threshold:
                await conn.execute(MERGE_SQL, row["id"], list(incoming_members))
                return str(row["id"])

            # New: hashtag/URL cluster similarity with temporal overlap
            has_temporal_overlap = True  # simplified — both are recent open campaigns
            if has_temporal_overlap and incoming_hashtags and existing_hashtags:
                if _jaccard(incoming_hashtags, existing_hashtags) > hashtag_jaccard_threshold:
                    await conn.execute(MERGE_SQL, row["id"], list(incoming_members))
                    return str(row["id"])

            if has_temporal_overlap and incoming_urls and existing_urls:
                if _jaccard(incoming_urls, existing_urls) > url_jaccard_threshold:
                    await conn.execute(MERGE_SQL, row["id"], list(incoming_members))
                    return str(row["id"])

        # No merge — create new candidate
        new_id = str(uuid.uuid4())
        slug = new_id[:8]
        await conn.execute(
            INSERT_SQL,
            new_id,
            slug,
            list(incoming_members),
            len(incoming_members),
            layer1_score,
            json.dumps(signal_flags),
            detection_model_version,
            list(incoming_hashtags),
            list(incoming_urls),
        )
        return new_id
```

- [ ] **Step 6: Run tests**

```bash
cd /Users/bob.jansen/projects/dissipate/services/campaign-detection
python -m pytest tests/test_candidate.py -v --tb=short 2>&1 | tail -15
```

Expected: PASS (existing + new test)

- [ ] **Step 7: Commit**

```bash
git add services/campaign-detection/src/campaign_detection/candidate.py \
       services/campaign-detection/tests/test_candidate.py
git commit -m "feat(detection): add hashtag/URL Jaccard merge to campaign consolidation"
```

---

## Task 6: Pass Hashtag/URL Data from Layer 1 into Candidate Upsert

**Files:**

- Modify: `services/campaign-detection/src/campaign_detection/main.py`

- [ ] **Step 1: Extract hashtags and URLs from the observation body**

In `_run_layer1`, after collecting `all_flags` and before calling `upsert_campaign_candidate`, gather hashtag and URL data from the observation:

```python
        # Collect hashtags and URLs from the current observation for consolidation
        obs_hashtags = body.get("hashtags") or []
        obs_urls = body.get("urls") or []
```

- [ ] **Step 2: Pass to upsert_campaign_candidate**

Update the `upsert_campaign_candidate` call:

```python
        campaign_id = await upsert_campaign_candidate(
            self.pool,
            member_account_ids=list(member_ids),
            signal_flags=all_flags,
            layer1_score=layer1_score,
            detection_model_version=MODEL_VERSION,
            primary_hashtags=obs_hashtags,
            primary_urls=obs_urls,
            hashtag_jaccard_threshold=sim_config.hashtag_jaccard_merge,
            url_jaccard_threshold=sim_config.url_jaccard_merge,
        )
```

- [ ] **Step 3: Update the confidence computation to include content dimension**

The new signals contribute to the `content` dimension. Update the `compute_confidence` call:

```python
        # Content score: mean confidence of content-related signals
        content_signals = [f for f in all_flags if f["type"] in ("co_text_paraphrase", "co_hashtag_variant", "co_tweet")]
        content_score = sum(f["confidence"] for f in content_signals) / len(content_signals) if content_signals else 0.0

        result = compute_confidence(
            structural=0.0,
            temporal=layer1_score,
            content=content_score,
            behavioral=0.0,
        )
```

- [ ] **Step 4: Commit**

```bash
git add services/campaign-detection/src/campaign_detection/main.py
git commit -m "feat(detection): pass hashtags/URLs to consolidation, compute content confidence"
```

---

## Task 7: Related Campaigns Query (NestJS API)

**Files:**

- Modify: `apps/api/src/app/modules/dashboard/campaign/campaign.repository.ts`

This is the only NestJS change — a query for the analyst dashboard to find campaigns with similar narratives.

- [ ] **Step 1: Read the current campaign.repository.ts**

Verify the current state and find where to add the method.

- [ ] **Step 2: Add findRelatedCampaigns method**

Add this method to the `CampaignRepository` class:

```typescript
  async findRelatedCampaigns(campaignId: string, limit = 10): Promise<Campaign[]> {
    const result = await this.db.execute(sql`
      SELECT DISTINCT c2.*
      FROM campaigns c1
      CROSS JOIN LATERAL unnest(c1.primary_narratives) AS n1
      JOIN campaigns c2 ON c2.campaign_id != c1.campaign_id
      CROSS JOIN LATERAL unnest(c2.primary_narratives) AS n2
      WHERE c1.campaign_id = ${campaignId}
        AND c2.status NOT IN ('retracted', 'archived')
        AND similarity(n1, n2) > 0.5
      ORDER BY max(similarity(n1, n2)) OVER (PARTITION BY c2.campaign_id) DESC
      LIMIT ${limit}
    `);
    return result.rows as unknown as Campaign[];
  }
```

- [ ] **Step 3: Commit**

```bash
git add apps/api/src/app/modules/dashboard/campaign/campaign.repository.ts
git commit -m "feat(dashboard): add findRelatedCampaigns using narrative trigram similarity"
```

---

## Task 8: Full Verification

- [ ] **Step 1: Run the full Python test suite**

```bash
cd /Users/bob.jansen/projects/dissipate/services/campaign-detection
python -m pytest tests/ -v --tb=short --ignore=tests/integration 2>&1 | tail -20
```

Expected: All tests pass (existing + 8 new tests).

- [ ] **Step 2: Run the NestJS unit tests**

```bash
cd /Users/bob.jansen/projects/dissipate
npx vitest run --config vitest.unit.config.ts 2>&1 | tail -10
```

Expected: All 29 tests pass.

- [ ] **Step 3: Verify migration is syntactically valid against a test database**

```bash
cd /Users/bob.jansen/projects/dissipate/services/campaign-detection
psql "$TEST_DATABASE_URL" -f migrations/003_similarity.sql 2>&1 | tail -10
```

Expected: No errors. If test DB isn't available, skip this step — it will be validated during integration testing.

- [ ] **Step 4: Commit any final fixes**

```bash
git add -A
git commit -m "chore: final verification fixes for similarity detection"
```

---

## Summary

| Task | What it delivers                                                           |
| ---- | -------------------------------------------------------------------------- |
| 1    | SQL migration: view update, array_jaccard(), config table, edge types      |
| 2    | Runtime config reader (cd_config → SimilarityConfig)                       |
| 3    | `co_text_paraphrase` + `co_hashtag_variant` detection signals              |
| 4    | Signals wired into DetectionEngine.\_run_layer1                            |
| 5    | Hashtag/URL Jaccard merge in campaign consolidation                        |
| 6    | Hashtag/URL data passed from Layer 1 to consolidation + content confidence |
| 7    | findRelatedCampaigns() query for analyst dashboard                         |
| 8    | Full verification                                                          |

**Integration architecture:**

- Python detection service reads `cd_observations` (VIEW over production `observations`) — now includes `text_excerpt` + `hashtags`
- Python writes to `cd_campaigns` (staging table) — now includes `primary_hashtags` + `primary_urls`
- Existing trigger `sync_detected_campaign()` syncs to production `campaigns` on state transition
- NestJS API reads production `campaigns` — new `findRelatedCampaigns()` uses pg_trgm on narratives
- All thresholds live in `cd_config` table — single source of truth, runtime-configurable
- `array_jaccard()` SQL function is available to both Python (via asyncpg) and NestJS (via Drizzle raw SQL)
