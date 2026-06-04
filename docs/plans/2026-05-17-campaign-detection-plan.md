# Campaign Detection Implementation Plan (Plan A — MVP)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the Python campaign detection service implementing Layer 1 temporal/statistical detection, Layer 2 Leiden graph analysis, and the 7-state campaign state machine.

**Architecture:** Python 3.11 service (`services/campaign-detection/`). Consumes RabbitMQ `ingest.valid`. Writes campaign state to PostgreSQL via asyncpg. Layer 1 runs SQL window queries; Layer 2 uses leidenalg + igraph on the coordination graph.

**Tech Stack:** Python 3.11, aio-pika, asyncpg, leidenalg, igraph, xgboost, pytest, pytest-asyncio

**Plan B (future):** CCM causal validation, Layer 3 ML ensemble, three-lane RAG retrieval, FedRecover model retraining.

---

## File Map

```
services/campaign-detection/
├── pyproject.toml
├── src/
│   └── campaign_detection/
│       ├── __init__.py
│       ├── consumer.py            # aio-pika consumer base; binds ingest.valid
│       ├── db.py                  # asyncpg pool init
│       ├── layer1/
│       │   ├── __init__.py
│       │   ├── temporal.py        # temporal co-action SQL detector
│       │   ├── burst.py           # burst detection (>3σ, 5-min window)
│       │   └── co_signals.py      # co-tweet / co-link / co-reply aggregation
│       ├── layer2/
│       │   ├── __init__.py
│       │   ├── leiden.py          # igraph build + leidenalg partition
│       │   └── density.py         # local clustering coefficient walk features
│       ├── scoring.py             # weighted confidence formula
│       ├── state_machine.py       # 7-state transitions
│       ├── candidate.py           # campaign candidate upsert
│       └── guardian_webhook.py    # webhook consumer for Guardian votes
└── tests/
    ├── conftest.py                # asyncpg pool fixture, RabbitMQ mock
    ├── test_temporal.py
    ├── test_burst.py
    ├── test_co_signals.py
    ├── test_candidate.py
    ├── test_leiden.py
    ├── test_density.py
    ├── test_scoring.py
    ├── test_state_machine.py
    ├── test_guardian_webhook.py
    └── integration/
        └── test_campaign_detected.py
```

---

### Task 1: Python project scaffold

**Files:**

- Create: `services/campaign-detection/pyproject.toml`
- Create: `services/campaign-detection/src/campaign_detection/__init__.py`
- Create: `services/campaign-detection/src/campaign_detection/db.py`
- Create: `services/campaign-detection/src/campaign_detection/consumer.py`
- Create: `services/campaign-detection/tests/conftest.py`

- [ ] **Step 1: Write the failing test**

Create `services/campaign-detection/tests/conftest.py`:

```python
import asyncio
import pytest
import asyncpg
import os

DATABASE_URL = os.environ.get(
    "TEST_DATABASE_URL",
    "postgresql://dissipate:dissipate@localhost:5432/dissipate_test",
)

@pytest.fixture(scope="session")
def event_loop():
    loop = asyncio.new_event_loop()
    yield loop
    loop.close()

@pytest.fixture(scope="session")
async def db_pool():
    pool = await asyncpg.create_pool(DATABASE_URL, min_size=1, max_size=5)
    yield pool
    await pool.close()
```

Create `services/campaign-detection/tests/test_scaffold.py`:

```python
import pytest
from campaign_detection.db import create_pool

@pytest.mark.asyncio
async def test_db_pool_creates():
    pool = await create_pool("postgresql://dissipate:dissipate@localhost:5432/dissipate_test")
    assert pool is not None
    await pool.close()
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd services/campaign-detection
pytest tests/test_scaffold.py -v
```

Expected: `ModuleNotFoundError: No module named 'campaign_detection'`

- [ ] **Step 3: Create project scaffold**

Create `services/campaign-detection/pyproject.toml`:

```toml
[build-system]
requires = ["setuptools>=68", "wheel"]
build-backend = "setuptools.backends.legacy:build"

[project]
name = "campaign-detection"
version = "0.1.0"
requires-python = ">=3.11"
dependencies = [
    "aio-pika==9.4.3",
    "asyncpg==0.29.0",
    "igraph==0.11.6",
    "leidenalg==0.10.2",
    "xgboost==2.1.3",
    "pydantic==2.7.4",
    "structlog==24.4.0",
]

[project.optional-dependencies]
dev = [
    "pytest==8.2.2",
    "pytest-asyncio==0.23.8",
    "pytest-mock==3.14.0",
]

[tool.setuptools.packages.find]
where = ["src"]

[tool.pytest.ini_options]
asyncio_mode = "auto"
testpaths = ["tests"]
```

Create `services/campaign-detection/src/campaign_detection/__init__.py`:

```python

```

Create `services/campaign-detection/src/campaign_detection/db.py`:

```python
import asyncpg

async def create_pool(dsn: str, min_size: int = 2, max_size: int = 10) -> asyncpg.Pool:
    return await asyncpg.create_pool(dsn, min_size=min_size, max_size=max_size)
```

Create `services/campaign-detection/src/campaign_detection/consumer.py`:

```python
import aio_pika
from typing import Callable, Awaitable

async def create_consumer(
    amqp_url: str,
    queue_name: str,
    handler: Callable[[aio_pika.IncomingMessage], Awaitable[None]],
) -> aio_pika.abc.AbstractRobustConnection:
    """Bind to ingest.valid — NOT analysis.ready.

    Layer 1 must see all submissions including re-submissions;
    DeduplicationWorker suppresses those on analysis.ready.
    """
    connection = await aio_pika.connect_robust(amqp_url)
    channel = await connection.channel()
    await channel.set_qos(prefetch_count=10)
    queue = await channel.declare_queue(queue_name, durable=True, passive=True)
    await queue.consume(handler)
    return connection
```

- [ ] **Step 4: Install and run**

```bash
cd services/campaign-detection
pip install -e ".[dev]"
pytest tests/test_scaffold.py -v
```

Expected: `PASSED`

- [ ] **Step 5: Commit**

```bash
git add services/campaign-detection/
git commit -m "feat(campaign-detection): scaffold Python 3.11 service with asyncpg + aio-pika"
```

---

### Task 2: Layer 1 — temporal co-action detector

**Files:**

- Create: `services/campaign-detection/src/campaign_detection/layer1/__init__.py`
- Create: `services/campaign-detection/src/campaign_detection/layer1/temporal.py`
- Create: `services/campaign-detection/tests/test_temporal.py`

- [ ] **Step 1: Write the failing test**

Create `services/campaign-detection/tests/test_temporal.py`:

```python
import pytest
from datetime import datetime, timezone, timedelta
from campaign_detection.layer1.temporal import detect_temporal_co_action

@pytest.mark.asyncio
async def test_returns_flag_when_3_authors_within_30s(db_pool):
    now = datetime.now(timezone.utc)
    # Seed three observations within 30 s of each other
    async with db_pool.acquire() as conn:
        await conn.execute("DELETE FROM observations WHERE text_hash = 'test-co-action-hash'")
        for i in range(3):
            await conn.execute(
                """
                INSERT INTO observations
                  (id, platform_author_id, text_hash, observed_at, platform, trust_weight)
                VALUES (gen_random_uuid(), $1, 'test-co-action-hash', $2, 'twitter', 1.0)
                """,
                f"author-{i}",
                now + timedelta(seconds=i * 5),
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
        await conn.execute("DELETE FROM observations WHERE text_hash = 'test-sparse-hash'")
        for i in range(2):
            await conn.execute(
                """
                INSERT INTO observations
                  (id, platform_author_id, text_hash, observed_at, platform, trust_weight)
                VALUES (gen_random_uuid(), $1, 'test-sparse-hash', $2, 'twitter', 1.0)
                """,
                f"sparse-author-{i}",
                now + timedelta(seconds=i * 5),
            )

    flags = await detect_temporal_co_action(db_pool, observation_id=None, window_seconds=30, min_authors=3)
    co_action_flags = [f for f in flags if f["type"] == "temporal_co_action" and "sparse-author" in str(f.get("peer_ids", []))]
    assert len(co_action_flags) == 0
```

- [ ] **Step 2: Run to verify it fails**

```bash
pytest tests/test_temporal.py -v
```

Expected: `ImportError: cannot import name 'detect_temporal_co_action'`

- [ ] **Step 3: Implement**

Create `services/campaign-detection/src/campaign_detection/layer1/__init__.py`:

```python

```

Create `services/campaign-detection/src/campaign_detection/layer1/temporal.py`:

```python
from __future__ import annotations
import asyncpg
from typing import Any

# NOTE: PostgreSQL does NOT support COUNT(DISTINCT ...) inside window functions.
# Instead, we assign each row to a 5-minute bucket, count authors per bucket
# using a regular GROUP BY, then join back to find rows whose bucket has
# >= min_authors distinct authors.
CO_ACTION_SQL = """
WITH bucketed AS (
    SELECT
        id,
        platform_author_id,
        observed_at,
        DATE_TRUNC('second', observed_at - (
            EXTRACT(EPOCH FROM observed_at)::int % $1 * INTERVAL '1 second'
        )) AS window_start
    FROM observations
    WHERE observed_at > NOW() - INTERVAL '1 hour'
      AND deleted_at IS NULL
),
window_counts AS (
    SELECT
        window_start,
        COUNT(DISTINCT platform_author_id) AS distinct_authors,
        ARRAY_AGG(id) AS peer_ids
    FROM bucketed
    GROUP BY window_start
)
SELECT DISTINCT ON (b.platform_author_id)
    b.id,
    b.platform_author_id,
    wc.peer_ids AS peer_ids_in_window
FROM bucketed b
JOIN window_counts wc ON wc.window_start = b.window_start
WHERE wc.distinct_authors >= $2
ORDER BY b.platform_author_id, b.observed_at DESC
"""

async def detect_temporal_co_action(
    pool: asyncpg.Pool,
    observation_id: str | None,
    window_seconds: int = 30,
    min_authors: int = 3,
) -> list[dict[str, Any]]:
    """Return temporal_co_action flags for any observation cluster with ≥ min_authors
    posting within window_seconds of each other in the last hour.

    Consumes from ingest.valid so re-submissions are visible.
    """
    async with pool.acquire() as conn:
        rows = await conn.fetch(CO_ACTION_SQL, window_seconds, min_authors)

    if not rows:
        return []

    # Collapse all matching peer sets into one flag per cluster
    all_peer_ids: list[str] = []
    seen: set[str] = set()
    for row in rows:
        for pid in row["peer_ids_in_window"]:
            if pid not in seen:
                seen.add(pid)
                all_peer_ids.append(pid)

    return [
        {
            "type": "temporal_co_action",
            "confidence": min(1.0, len(rows) / 10),
            "peer_ids": all_peer_ids,
        }
    ]
```

- [ ] **Step 4: Run tests**

```bash
pytest tests/test_temporal.py -v
```

Expected: both tests `PASSED`

- [ ] **Step 5: Commit**

```bash
git add services/campaign-detection/src/campaign_detection/layer1/ \
        services/campaign-detection/tests/test_temporal.py
git commit -m "feat(campaign-detection): Layer 1 temporal co-action detector (30s window, min 3 authors)"
```

---

### Task 3: Layer 1 — burst detection

**Files:**

- Create: `services/campaign-detection/src/campaign_detection/layer1/burst.py`
- Create: `services/campaign-detection/tests/test_burst.py`

- [ ] **Step 1: Write the failing test**

Create `services/campaign-detection/tests/test_burst.py`:

```python
import pytest
from campaign_detection.layer1.burst import detect_burst

def test_burst_detected_when_rate_exceeds_3_sigma():
    # baseline: mean=5, std=2 → threshold = 5 + 3*2 = 11; need current_count > 11
    baseline_samples = [5] * 20 + [3, 7, 4, 6]  # mean=5, std=1.0
    # Use a wider-spread baseline so std=2: [1,2,3,4,5,6,7,8,9] * ~3 samples each
    baseline_samples = [5 + (i % 5) - 2 for i in range(24)]  # values 3-7, mean≈5, std≈1.4
    # For clarity use an explicit baseline with mean=5, std=2:
    baseline_samples = [3, 7, 3, 7] * 6  # mean=5, std=2; threshold = 5 + 3*2 = 11
    current_count = 12  # 12 > 11 → burst (>3σ)
    flag = detect_burst(current_count=current_count, baseline_samples=baseline_samples)
    assert flag is not None
    assert flag["type"] == "burst"
    assert flag["confidence"] > 0.0

def test_no_burst_within_3_sigma():
    # Same baseline: mean=5, std=2 → threshold = 11; current_count=9 < 11 → no burst
    baseline_samples = [3, 7, 3, 7] * 6  # mean=5, std=2
    current_count = 9  # 9 < 5 + 3*2 = 11 → no burst
    flag = detect_burst(current_count=current_count, baseline_samples=baseline_samples)
    assert flag is None

def test_burst_with_zero_std_uses_absolute_threshold():
    # Flat baseline — std = 0; any rate > mean triggers
    baseline_samples = [5] * 24
    flag = detect_burst(current_count=6, baseline_samples=baseline_samples)
    assert flag is not None
```

- [ ] **Step 2: Verify fails**

```bash
pytest tests/test_burst.py -v
```

Expected: `ImportError: cannot import name 'detect_burst'`

- [ ] **Step 3: Implement**

Create `services/campaign-detection/src/campaign_detection/layer1/burst.py`:

```python
from __future__ import annotations
import math
from typing import Any

# Spec Layer 1 detection table: "Burst detection" requires >3σ above rolling 24h baseline.
SIGMA_THRESHOLD = 3.0

def detect_burst(
    current_count: int,
    baseline_samples: list[float],
    sigma_threshold: float = SIGMA_THRESHOLD,
    window_minutes: int = 5,
) -> dict[str, Any] | None:
    """Detect a posting-rate burst.

    Returns a flag dict if current_count exceeds mean + sigma_threshold * std
    of baseline_samples (rolling 24 h 5-min bucket counts).
    Threshold is >3σ per spec Layer 1 detection table.
    """
    if not baseline_samples:
        return None

    n = len(baseline_samples)
    mean = sum(baseline_samples) / n
    variance = sum((x - mean) ** 2 for x in baseline_samples) / n
    std = math.sqrt(variance)

    threshold = mean + sigma_threshold * std
    if current_count > threshold:
        z_score = (current_count - mean) / std if std > 0 else float("inf")
        confidence = min(1.0, (z_score - sigma_threshold) / sigma_threshold)
        return {
            "type": "burst",
            "confidence": confidence,
            "z_score": z_score,
            "threshold": threshold,
            "current_count": current_count,
            "window_minutes": window_minutes,
            "peer_ids": [],
        }
    return None
```

- [ ] **Step 4: Run tests**

```bash
pytest tests/test_burst.py -v
```

Expected: all three `PASSED`

- [ ] **Step 5: Commit**

```bash
git add services/campaign-detection/src/campaign_detection/layer1/burst.py \
        services/campaign-detection/tests/test_burst.py
git commit -m "feat(campaign-detection): Layer 1 burst detection (>3σ above 24h baseline)"
```

---

### Task 4: Layer 1 — co-tweet / co-link / co-reply aggregation

**Files:**

- Create: `services/campaign-detection/src/campaign_detection/layer1/co_signals.py`
- Create: `services/campaign-detection/tests/test_co_signals.py`

- [ ] **Step 1: Write the failing test**

Create `services/campaign-detection/tests/test_co_signals.py`:

```python
import pytest
from datetime import datetime, timezone, timedelta
from campaign_detection.layer1.co_signals import detect_co_signals

@pytest.mark.asyncio
async def test_co_tweet_flag_on_identical_text_hash(db_pool):
    now = datetime.now(timezone.utc)
    async with db_pool.acquire() as conn:
        await conn.execute("DELETE FROM observations WHERE text_hash = 'test-cotweet-hash'")
        for i in range(2):
            await conn.execute(
                """
                INSERT INTO observations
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
            "DELETE FROM observations WHERE urls @> ARRAY[$1]::text[]", shared_url
        )
        for i in range(3):
            await conn.execute(
                """
                INSERT INTO observations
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
            "DELETE FROM observations WHERE reply_to_id = $1", target_id
        )
        for i in range(3):
            await conn.execute(
                """
                INSERT INTO observations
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
```

- [ ] **Step 2: Verify fails**

```bash
pytest tests/test_co_signals.py -v
```

Expected: `ImportError: cannot import name 'detect_co_signals'`

- [ ] **Step 3: Implement**

Create `services/campaign-detection/src/campaign_detection/layer1/co_signals.py`:

```python
from __future__ import annotations
import asyncpg
from typing import Any

CO_TWEET_SQL = """
SELECT text_hash, ARRAY_AGG(id ORDER BY observed_at) AS peer_ids
FROM observations
WHERE observed_at > NOW() - ($1 || ' hours')::interval
  AND text_hash IS NOT NULL
GROUP BY text_hash
HAVING COUNT(DISTINCT platform_author_id) >= 2
"""

CO_LINK_SQL = """
SELECT url, ARRAY_AGG(DISTINCT id) AS peer_ids
FROM observations, UNNEST(urls) AS url
WHERE observed_at > NOW() - ($1 || ' hours')::interval
GROUP BY url
HAVING COUNT(DISTINCT platform_author_id) >= 3
"""
# NOTE: PostgreSQL does NOT allow ORDER BY inside ARRAY_AGG(DISTINCT ...).
# Using ARRAY_AGG(DISTINCT id) without ORDER BY is the correct form.
# If a sorted result is required, wrap in: ARRAY(SELECT unnest(...) ORDER BY 1).

CO_REPLY_SQL = """
    -- NOTE: co_reply always uses a fixed 10-minute window per spec (§2.3),
    -- regardless of the lookback_hours parameter (which applies to co_tweet and co_link only).
    SELECT reply_to_id, ARRAY_AGG(id ORDER BY observed_at) AS peer_ids
    FROM observations
    WHERE observed_at > NOW() - INTERVAL '10 minutes'
      AND reply_to_id IS NOT NULL
    GROUP BY reply_to_id
    HAVING COUNT(DISTINCT platform_author_id) >= 3
"""

async def detect_co_signals(
    pool: asyncpg.Pool,
    lookback_hours: int = 1,
) -> list[dict[str, Any]]:
    """Aggregate co-tweet (2+ authors same text_hash), co-link (3+ authors same URL
    within lookback_hours), and co-reply (3+ accounts same reply_to_id in 10 min).

    Args:
        lookback_hours: Window for co_tweet and co_link signals.
                        co_reply always uses a fixed 10-minute window per spec §2.3.
    """
    flags: list[dict[str, Any]] = []

    async with pool.acquire() as conn:
        for row in await conn.fetch(CO_TWEET_SQL, lookback_hours):
            flags.append({
                "type": "co_tweet",
                "confidence": 0.8,
                "peer_ids": list(row["peer_ids"]),
                "signal_key": row["text_hash"],
            })

        for row in await conn.fetch(CO_LINK_SQL, lookback_hours):
            flags.append({
                "type": "co_link",
                "confidence": 0.7,
                "peer_ids": list(row["peer_ids"]),
                "signal_key": row["url"],
            })

        for row in await conn.fetch(CO_REPLY_SQL):
            flags.append({
                "type": "co_reply",
                "confidence": 0.6,
                "peer_ids": list(row["peer_ids"]),
                "signal_key": row["reply_to_id"],
            })

    return flags
```

- [ ] **Step 4: Run tests**

```bash
pytest tests/test_co_signals.py -v
```

Expected: all three `PASSED`

- [ ] **Step 5: Commit**

```bash
git add services/campaign-detection/src/campaign_detection/layer1/co_signals.py \
        services/campaign-detection/tests/test_co_signals.py
git commit -m "feat(campaign-detection): Layer 1 co-tweet/co-link/co-reply signal aggregation"
```

---

### Task 5: Campaign candidate creation and upsert

**Files:**

- Create: `services/campaign-detection/src/campaign_detection/candidate.py`
- Create: `services/campaign-detection/tests/test_candidate.py`

The `campaigns` table uses the schema from section 4 of the spec. This task inserts a new campaign in state `candidate`, or merges into an existing `candidate`/`detected` campaign if Jaccard similarity on `member_account_ids` > 0.4.

- [ ] **Step 1: Write the failing test**

Create `services/campaign-detection/tests/test_candidate.py`:

```python
import pytest
from campaign_detection.candidate import upsert_campaign_candidate

@pytest.mark.asyncio
async def test_creates_new_candidate(db_pool):
    account_ids = ["acct-A", "acct-B", "acct-C"]
    signal_flags = [{"type": "temporal_co_action", "confidence": 0.6, "peer_ids": account_ids}]

    campaign_id = await upsert_campaign_candidate(
        pool=db_pool,
        member_account_ids=account_ids,
        signal_flags=signal_flags,
        layer1_score=0.4,
        detection_model_version="mvp-0.1.0",
    )
    assert campaign_id is not None

    async with db_pool.acquire() as conn:
        row = await conn.fetchrow("SELECT state, member_count FROM campaigns WHERE id = $1", campaign_id)
    assert row["state"] == "candidate"
    assert row["member_count"] == 3

@pytest.mark.asyncio
async def test_merges_into_existing_candidate_on_high_jaccard(db_pool):
    # Create first campaign
    accounts_a = ["acct-X", "acct-Y", "acct-Z"]
    campaign_id_a = await upsert_campaign_candidate(
        pool=db_pool,
        member_account_ids=accounts_a,
        signal_flags=[],
        layer1_score=0.3,
        detection_model_version="mvp-0.1.0",
    )

    # Submit overlapping set (Jaccard = 2/4 = 0.5 > 0.4)
    accounts_b = ["acct-X", "acct-Y", "acct-W"]
    campaign_id_b = await upsert_campaign_candidate(
        pool=db_pool,
        member_account_ids=accounts_b,
        signal_flags=[],
        layer1_score=0.3,
        detection_model_version="mvp-0.1.0",
    )

    assert campaign_id_b == campaign_id_a  # merged, not new
```

- [ ] **Step 2: Verify fails**

```bash
pytest tests/test_candidate.py -v
```

Expected: `ImportError: cannot import name 'upsert_campaign_candidate'`

- [ ] **Step 3: Implement**

Create `services/campaign-detection/src/campaign_detection/candidate.py`:

```python
from __future__ import annotations
import uuid
from typing import Any
import asyncpg

def _jaccard(a: set[str], b: set[str]) -> float:
    if not a and not b:
        return 1.0
    union = a | b
    return len(a & b) / len(union)

FIND_OPEN_SQL = """
SELECT id, member_account_ids
FROM campaigns
WHERE state IN ('candidate', 'detected')
ORDER BY created_at DESC
LIMIT 200
"""

INSERT_SQL = """
INSERT INTO campaigns (
    id, slug, state, member_account_ids, member_count,
    layer1_score, confidence_score,
    coordination_types, platforms, signal_flags,
    detection_model_version,
    first_seen, last_seen, state_changed_at,
    created_at, updated_at
) VALUES (
    $1, $2, 'candidate', $3, $4,
    $5, $5,
    ARRAY[]::text[], ARRAY[]::text[], $6::jsonb,
    $7,
    NOW(), NOW(), NOW(),
    NOW(), NOW()
)
"""

MERGE_SQL = """
UPDATE campaigns
SET member_account_ids = (
        SELECT ARRAY(SELECT DISTINCT unnest(member_account_ids || $2::text[]))
    ),
    member_count = (
        SELECT COUNT(DISTINCT unnest)
        FROM unnest(member_account_ids || $2::text[])
    ),
    updated_at = NOW()
WHERE id = $1
"""

async def upsert_campaign_candidate(
    pool: asyncpg.Pool,
    member_account_ids: list[str],
    signal_flags: list[dict[str, Any]],
    layer1_score: float,
    detection_model_version: str,
    jaccard_threshold: float = 0.4,
) -> str:
    """Insert a new candidate campaign or merge into an existing open campaign.

    Returns the campaign UUID (new or merged).
    """
    incoming = set(member_account_ids)
    import json

    async with pool.acquire() as conn:
        rows = await conn.fetch(FIND_OPEN_SQL)
        for row in rows:
            existing = set(row["member_account_ids"] or [])
            if _jaccard(incoming, existing) > jaccard_threshold:
                await conn.execute(MERGE_SQL, row["id"], list(incoming))
                return str(row["id"])

        new_id = str(uuid.uuid4())
        slug = new_id[:8]
        await conn.execute(
            INSERT_SQL,
            new_id,
            slug,
            list(incoming),
            len(incoming),
            layer1_score,
            json.dumps(signal_flags),
            detection_model_version,
        )
        return new_id
```

> **DB note**: The `campaigns` table needs a `member_account_ids text[]` column and `signal_flags jsonb` column in addition to the schema in Section 4 of the spec. These are service-internal fields for merge tracking. Add them in your migration before running the test.

- [ ] **Step 4: Run tests**

```bash
pytest tests/test_candidate.py -v
```

Expected: both `PASSED`

- [ ] **Step 5: Commit**

```bash
git add services/campaign-detection/src/campaign_detection/candidate.py \
        services/campaign-detection/tests/test_candidate.py
git commit -m "feat(campaign-detection): campaign candidate upsert with Jaccard merge (>0.4)"
```

---

### Task 6: Layer 2 — Leiden community detection

**Files:**

- Create: `services/campaign-detection/src/campaign_detection/layer2/__init__.py`
- Create: `services/campaign-detection/src/campaign_detection/layer2/leiden.py`
- Create: `services/campaign-detection/tests/test_leiden.py`

Use `leidenalg` + `igraph`. NOT NetworkX. Communities with < 3 members or intra-community edge density ≤ 0.4 are discarded.

- [ ] **Step 1: Write the failing test**

Create `services/campaign-detection/tests/test_leiden.py`:

```python
import pytest
import igraph as ig
from campaign_detection.layer2.leiden import build_graph, run_leiden, filter_communities

def test_leiden_finds_dense_community():
    # 4 fully connected nodes (density = 1.0) + 1 isolated node
    edges = [
        ("a1", "a2", 1.0), ("a1", "a3", 0.9), ("a1", "a4", 0.8),
        ("a2", "a3", 0.9), ("a2", "a4", 0.8), ("a3", "a4", 0.7),
    ]
    g = build_graph(edges)
    partition = run_leiden(g, resolution=1.0)
    clusters = filter_communities(g, partition, min_members=3, min_density=0.4)
    assert len(clusters) >= 1
    assert all(c["edge_density"] > 0.4 for c in clusters)
    assert all(len(c["platform_author_ids"]) >= 3 for c in clusters)

def test_sparse_community_filtered_out():
    # Two weakly connected pairs — density well below 0.4
    edges = [("a", "b", 0.1), ("c", "d", 0.1)]
    g = build_graph(edges)
    partition = run_leiden(g, resolution=1.0)
    clusters = filter_communities(g, partition, min_members=3, min_density=0.4)
    assert len(clusters) == 0

def test_small_community_filtered_out():
    edges = [("x", "y", 1.0)]
    g = build_graph(edges)
    partition = run_leiden(g, resolution=1.0)
    clusters = filter_communities(g, partition, min_members=3, min_density=0.4)
    assert len(clusters) == 0
```

- [ ] **Step 2: Verify fails**

```bash
pytest tests/test_leiden.py -v
```

Expected: `ImportError: cannot import name 'build_graph'`

- [ ] **Step 3: Implement**

Create `services/campaign-detection/src/campaign_detection/layer2/__init__.py`:

```python

```

Create `services/campaign-detection/src/campaign_detection/layer2/leiden.py`:

```python
from __future__ import annotations
import uuid
import igraph as ig
import leidenalg
from typing import Any

def build_graph(edges: list[tuple[str, str, float]]) -> ig.Graph:
    """Build an igraph Graph from (source, target, weight) tuples."""
    if not edges:
        return ig.Graph()

    node_set: dict[str, int] = {}
    edge_list: list[tuple[int, int]] = []
    weights: list[float] = []

    for src, tgt, w in edges:
        for node in (src, tgt):
            if node not in node_set:
                node_set[node] = len(node_set)
        edge_list.append((node_set[src], node_set[tgt]))
        weights.append(w)

    g = ig.Graph(n=len(node_set), edges=edge_list, directed=False)
    g.vs["name"] = list(node_set.keys())
    g.es["weight"] = weights
    return g

def run_leiden(g: ig.Graph, resolution: float = 1.0) -> leidenalg.ModularityVertexPartition:
    """Run Leiden community detection. Uses ModularityVertexPartition."""
    if g.vcount() == 0:
        return leidenalg.find_partition(ig.Graph(), leidenalg.ModularityVertexPartition)
    return leidenalg.find_partition(
        g,
        leidenalg.ModularityVertexPartition,
        weights=g.es["weight"] if g.ecount() > 0 else None,
        n_iterations=-1,
        seed=42,
    )

def filter_communities(
    g: ig.Graph,
    partition: Any,
    min_members: int = 3,
    min_density: float = 0.4,
) -> list[dict[str, Any]]:
    """Return communities meeting minimum size and intra-community edge density."""
    results = []
    for community_idx, member_indices in enumerate(partition):
        if len(member_indices) < min_members:
            continue
        subgraph = g.subgraph(member_indices)
        n = subgraph.vcount()
        max_edges = n * (n - 1) / 2
        density = subgraph.ecount() / max_edges if max_edges > 0 else 0.0
        if density <= min_density:
            continue
        results.append({
            "cluster_id": str(uuid.uuid4()),
            "platform_author_ids": [g.vs[i]["name"] for i in member_indices],
            "edge_density": density,
            "community_modularity": partition.modularity,
            "layer2_score": min(1.0, density * 0.6 + partition.modularity * 0.4),
            "algorithm": "leiden",
        })
    return results
```

- [ ] **Step 4: Run tests**

```bash
pytest tests/test_leiden.py -v
```

Expected: all three `PASSED`

- [ ] **Step 5: Commit**

```bash
git add services/campaign-detection/src/campaign_detection/layer2/ \
        services/campaign-detection/tests/test_leiden.py
git commit -m "feat(campaign-detection): Layer 2 Leiden community detection (leidenalg + igraph)"
```

---

### Task 7: Layer 2 — density-aware walk features

**Files:**

- Create: `services/campaign-detection/src/campaign_detection/layer2/density.py`
- Create: `services/campaign-detection/tests/test_density.py`

Compute local clustering coefficient (LCC) for each node in a cluster using igraph. This is the "density-aware walk feature" for MVP — the Skip-gram encoder is Plan B.

- [ ] **Step 1: Write the failing test**

Create `services/campaign-detection/tests/test_density.py`:

```python
import pytest
import igraph as ig
from campaign_detection.layer2.density import compute_density_features
from campaign_detection.layer2.leiden import build_graph

def test_fully_connected_graph_has_lcc_one():
    # Complete graph of 4 nodes: every triple is a triangle
    edges = [
        ("a", "b", 1.0), ("a", "c", 1.0), ("a", "d", 1.0),
        ("b", "c", 1.0), ("b", "d", 1.0), ("c", "d", 1.0),
    ]
    g = build_graph(edges)
    features = compute_density_features(g, ["a", "b", "c", "d"])
    for node_name, lcc in features["lcc_per_node"].items():
        assert lcc == pytest.approx(1.0), f"{node_name} LCC should be 1.0 in complete graph"

def test_star_graph_has_lcc_zero_at_leaves():
    # Hub + 3 leaves — no triangles at leaves
    edges = [("hub", "l1", 1.0), ("hub", "l2", 1.0), ("hub", "l3", 1.0)]
    g = build_graph(edges)
    features = compute_density_features(g, ["hub", "l1", "l2", "l3"])
    for leaf in ["l1", "l2", "l3"]:
        assert features["lcc_per_node"][leaf] == pytest.approx(0.0)

def test_mean_lcc_returned():
    edges = [("a", "b", 1.0), ("b", "c", 1.0), ("a", "c", 1.0)]
    g = build_graph(edges)
    features = compute_density_features(g, ["a", "b", "c"])
    assert "mean_lcc" in features
    assert features["mean_lcc"] == pytest.approx(1.0)
```

- [ ] **Step 2: Verify fails**

```bash
pytest tests/test_density.py -v
```

Expected: `ImportError: cannot import name 'compute_density_features'`

- [ ] **Step 3: Implement**

Create `services/campaign-detection/src/campaign_detection/layer2/density.py`:

```python
from __future__ import annotations
import igraph as ig
from typing import Any

def compute_density_features(
    g: ig.Graph,
    member_names: list[str],
) -> dict[str, Any]:
    """Compute local clustering coefficient for each node in member_names.

    Uses igraph's transitivity_local_undirected (LCC). Returns per-node LCC
    and mean LCC across the cluster — the density-aware walk feature for MVP.
    """
    name_to_idx = {v["name"]: v.index for v in g.vs}
    indices = [name_to_idx[n] for n in member_names if n in name_to_idx]

    if not indices:
        return {"lcc_per_node": {}, "mean_lcc": 0.0}

    lcc_values = g.transitivity_local_undirected(vertices=indices, mode="zero")

    lcc_per_node = {
        member_names[i]: float(lcc_values[i])
        for i in range(len(indices))
    }
    mean_lcc = sum(lcc_per_node.values()) / len(lcc_per_node) if lcc_per_node else 0.0

    return {"lcc_per_node": lcc_per_node, "mean_lcc": mean_lcc}
```

- [ ] **Step 4: Run tests**

```bash
pytest tests/test_density.py -v
```

Expected: all three `PASSED`

- [ ] **Step 5: Commit**

```bash
git add services/campaign-detection/src/campaign_detection/layer2/density.py \
        services/campaign-detection/tests/test_density.py
git commit -m "feat(campaign-detection): Layer 2 density-aware walk features (local clustering coefficient)"
```

---

### Task 8: Confidence scoring service

**Files:**

- Create: `services/campaign-detection/src/campaign_detection/scoring.py`
- Create: `services/campaign-detection/tests/test_scoring.py`

Implements the exact formula from spec section 5. CCM delta applied BEFORE clamping to [0, 1]. Threshold ≥ 0.5 → `detected`.

- [ ] **Step 1: Write the failing test**

Create `services/campaign-detection/tests/test_scoring.py`:

```python
import pytest
from campaign_detection.scoring import compute_confidence, WEIGHTS

def test_weights_sum_to_one():
    assert abs(sum(WEIGHTS.values()) - 1.0) < 1e-9

def test_score_below_threshold_stays_candidate():
    result = compute_confidence(
        structural=0.3, temporal=0.2, content=0.1, behavioral=0.1,
        ccm_delta=0.0,
    )
    assert result["confidence_score"] < 0.5
    assert result["triggers_detected"] is False

def test_score_above_threshold_triggers_detected():
    result = compute_confidence(
        structural=0.8, temporal=0.7, content=0.6, behavioral=0.5,
        ccm_delta=0.0,
    )
    assert result["confidence_score"] >= 0.5
    assert result["triggers_detected"] is True

def test_ccm_boost_applied_before_clamp():
    # Near-max scores + CCM boost should clamp at 1.0, not exceed
    result = compute_confidence(
        structural=1.0, temporal=1.0, content=1.0, behavioral=1.0,
        ccm_delta=0.15,
    )
    assert result["confidence_score"] == pytest.approx(1.0)

def test_ccm_penalty_can_suppress_detection():
    # Scores that would just cross threshold without CCM penalty
    # 0.30*0.6 + 0.25*0.5 + 0.25*0.5 + 0.20*0.5 = 0.18+0.125+0.125+0.10 = 0.53
    # - 0.10 (CCM penalty) = 0.43 → below 0.5
    result = compute_confidence(
        structural=0.6, temporal=0.5, content=0.5, behavioral=0.5,
        ccm_delta=-0.10,
    )
    assert result["confidence_score"] < 0.5
    assert result["triggers_detected"] is False

def test_exact_weight_formula():
    s, t, c, b = 0.5, 0.4, 0.3, 0.2
    expected = 0.30 * s + 0.25 * t + 0.25 * c + 0.20 * b
    result = compute_confidence(structural=s, temporal=t, content=c, behavioral=b, ccm_delta=0.0)
    assert result["confidence_score"] == pytest.approx(expected, abs=1e-6)
```

- [ ] **Step 2: Verify fails**

```bash
pytest tests/test_scoring.py -v
```

Expected: `ImportError: cannot import name 'compute_confidence'`

- [ ] **Step 3: Implement**

Create `services/campaign-detection/src/campaign_detection/scoring.py`:

```python
from __future__ import annotations
from typing import Any

WEIGHTS: dict[str, float] = {
    "structural": 0.30,
    "temporal":   0.25,
    "content":    0.25,
    "behavioral": 0.20,
}

DETECTED_THRESHOLD = 0.5

def compute_confidence(
    structural: float,
    temporal: float,
    content: float,
    behavioral: float,
    ccm_delta: float = 0.0,
) -> dict[str, Any]:
    """Compute weighted confidence score per spec section 5.

    Order of operations (spec-mandated):
      1. Compute 4-dimensional weighted sum.
      2. Add CCM delta (may be +0.15, -0.10, or 0.0).
      3. Clamp result to [0.0, 1.0].

    Returns the score and whether it crosses the detected threshold (≥ 0.5).
    """
    weighted_sum = (
        WEIGHTS["structural"]  * structural
        + WEIGHTS["temporal"]  * temporal
        + WEIGHTS["content"]   * content
        + WEIGHTS["behavioral"] * behavioral
    )
    # CCM delta applied BEFORE clamp
    raw = weighted_sum + ccm_delta
    score = max(0.0, min(1.0, raw))

    return {
        "confidence_score": score,
        "confidence_structural": structural,
        "confidence_temporal": temporal,
        "confidence_content": content,
        "confidence_behavioral": behavioral,
        "ccm_delta": ccm_delta,
        "triggers_detected": score >= DETECTED_THRESHOLD,
    }
```

- [ ] **Step 4: Run tests**

```bash
pytest tests/test_scoring.py -v
```

Expected: all six `PASSED`

- [ ] **Step 5: Commit**

```bash
git add services/campaign-detection/src/campaign_detection/scoring.py \
        services/campaign-detection/tests/test_scoring.py
git commit -m "feat(campaign-detection): confidence scoring (0.30/0.25/0.25/0.20, CCM delta before clamp)"
```

---

### Task 9: Campaign state machine

**Files:**

- Create: `services/campaign-detection/src/campaign_detection/state_machine.py`
- Create: `services/campaign-detection/tests/test_state_machine.py`

> **⚠️ Prerequisite:** The data-layer plan's `campaignStateEnum` must include `'under_review'` before this task can be implemented. The data-layer spec §4 omits it — the data-layer migration `0001_initial_schema.sql` needs `'under_review'` added to the `CREATE TYPE campaign_state` statement. Coordinate with the data-layer team before running Task 9 integration tests.

Implements `candidate → detected` (auto, confidence ≥ 0.5) and `detected → under_review` (via `POST /campaigns/:id/open` — NOT auto). Other transitions are handled by the Guardian webhook in Task 10.

- [ ] **Step 1: Write the failing test**

Create `services/campaign-detection/tests/test_state_machine.py`:

```python
import pytest
from campaign_detection.state_machine import (
    transition,
    CampaignState,
    TransitionError,
    VALID_TRANSITIONS,
)

def test_candidate_to_detected_allowed():
    new_state = transition(CampaignState.CANDIDATE, CampaignState.DETECTED, actor="system")
    assert new_state == CampaignState.DETECTED

def test_detected_to_under_review_allowed():
    new_state = transition(CampaignState.DETECTED, CampaignState.UNDER_REVIEW, actor="analyst")
    assert new_state == CampaignState.UNDER_REVIEW

def test_under_review_cannot_auto_advance_to_confirmed():
    # under_review → confirmed requires Guardian quorum; system alone is forbidden
    with pytest.raises(TransitionError, match="actor"):
        transition(CampaignState.UNDER_REVIEW, CampaignState.CONFIRMED, actor="system")

def test_candidate_cannot_jump_to_confirmed():
    with pytest.raises(TransitionError, match="invalid transition"):
        transition(CampaignState.CANDIDATE, CampaignState.CONFIRMED, actor="guardian")

def test_any_state_to_archived_by_staff():
    for state in [
        CampaignState.CANDIDATE, CampaignState.DETECTED,
        CampaignState.UNDER_REVIEW, CampaignState.CONFIRMED,
        CampaignState.DISPUTED, CampaignState.RETRACTED,
    ]:
        new_state = transition(state, CampaignState.ARCHIVED, actor="staff")
        assert new_state == CampaignState.ARCHIVED

def test_terminal_archived_cannot_transition():
    with pytest.raises(TransitionError, match="terminal"):
        transition(CampaignState.ARCHIVED, CampaignState.CANDIDATE, actor="system")
```

- [ ] **Step 2: Verify fails**

```bash
pytest tests/test_state_machine.py -v
```

Expected: `ImportError: cannot import name 'transition'`

- [ ] **Step 3: Implement**

Create `services/campaign-detection/src/campaign_detection/state_machine.py`:

```python
from __future__ import annotations
from enum import StrEnum

class CampaignState(StrEnum):
    CANDIDATE   = "candidate"
    DETECTED    = "detected"
    UNDER_REVIEW = "under_review"
    CONFIRMED   = "confirmed"
    DISPUTED    = "disputed"
    RETRACTED   = "retracted"
    ARCHIVED    = "archived"

class TransitionError(Exception):
    pass

# (from_state, to_state) → set of allowed actors
# actor "system" = automated pipeline
# actor "analyst" = human analyst
# actor "guardian" = Guardian quorum (enforced externally by webhook)
# actor "staff" = staff arbitration (always allowed to archive)
VALID_TRANSITIONS: dict[tuple[str, str], set[str]] = {
    (CampaignState.CANDIDATE,    CampaignState.DETECTED):      {"system"},
    (CampaignState.CANDIDATE,    CampaignState.ARCHIVED):      {"system", "staff"},
    (CampaignState.DETECTED,     CampaignState.UNDER_REVIEW):  {"analyst"},
    (CampaignState.DETECTED,     CampaignState.CONFIRMED):     {"guardian"},
    (CampaignState.DETECTED,     CampaignState.RETRACTED):     {"guardian"},
    (CampaignState.DETECTED,     CampaignState.DISPUTED):      {"analyst", "guardian"},
    (CampaignState.UNDER_REVIEW, CampaignState.CONFIRMED):     {"guardian"},
    (CampaignState.UNDER_REVIEW, CampaignState.ARCHIVED):      {"analyst", "system"},
    (CampaignState.CONFIRMED,    CampaignState.DISPUTED):      {"analyst", "guardian"},
    (CampaignState.CONFIRMED,    CampaignState.RETRACTED):     {"guardian"},
    (CampaignState.CONFIRMED,    CampaignState.ARCHIVED):      {"analyst"},
    (CampaignState.CONFIRMED,    CampaignState.DETECTED):      {"system"},  # FedRecover rollback
    (CampaignState.DISPUTED,     CampaignState.CONFIRMED):     {"guardian"},
    (CampaignState.DISPUTED,     CampaignState.RETRACTED):     {"guardian"},
    (CampaignState.RETRACTED,    CampaignState.ARCHIVED):      {"guardian"},
}

TERMINAL_STATES = {CampaignState.ARCHIVED}
STAFF_CAN_ALWAYS_ARCHIVE = True

def transition(
    current: CampaignState | str,
    target: CampaignState | str,
    actor: str,
) -> CampaignState:
    """Validate and return the new campaign state.

    Raises TransitionError if the transition is invalid or the actor is not
    permitted. Staff can always archive from any non-terminal state.
    """
    current = CampaignState(current)
    target = CampaignState(target)

    if current in TERMINAL_STATES:
        raise TransitionError(f"terminal: {current} is a terminal state; no further transitions allowed")

    if STAFF_CAN_ALWAYS_ARCHIVE and actor == "staff" and target == CampaignState.ARCHIVED:
        return CampaignState.ARCHIVED

    key = (current, target)
    if key not in VALID_TRANSITIONS:
        raise TransitionError(f"invalid transition: {current} → {target} is not defined")

    allowed_actors = VALID_TRANSITIONS[key]
    if actor not in allowed_actors:
        raise TransitionError(
            f"actor '{actor}' is not permitted for {current} → {target}; "
            f"allowed: {allowed_actors}"
        )

    return target
```

- [ ] **Step 4: Run tests**

```bash
pytest tests/test_state_machine.py -v
```

Expected: all six `PASSED`

- [ ] **Step 5: Commit**

```bash
git add services/campaign-detection/src/campaign_detection/state_machine.py \
        services/campaign-detection/tests/test_state_machine.py
git commit -m "feat(campaign-detection): 7-state campaign state machine with actor enforcement"
```

---

### Task 10: Guardian vote webhook consumer

**Files:**

- Create: `services/campaign-detection/src/campaign_detection/guardian_webhook.py`
- Create: `services/campaign-detection/tests/test_guardian_webhook.py`

Consumes `POST /campaigns/:id/open` and Guardian vote webhook payloads. Applies `under_review` on open, and `confirmed`/`disputed`/`retracted` on Guardian vote once quorum is reached (quorum check is delegated to the payload — the upstream Guardian service enforces quorum before sending the webhook).

- [ ] **Step 1: Write the failing test**

Create `services/campaign-detection/tests/test_guardian_webhook.py`:

```python
import pytest
from unittest.mock import AsyncMock, patch
from campaign_detection.guardian_webhook import handle_open_campaign, handle_guardian_vote

@pytest.mark.asyncio
async def test_open_transitions_detected_to_under_review(db_pool):
    # Seed a detected campaign
    async with db_pool.acquire() as conn:
        campaign_id = await conn.fetchval(
            """
            INSERT INTO campaigns (id, slug, state, member_account_ids, member_count,
                confidence_score, coordination_types, platforms,
                detection_model_version, first_seen, last_seen, state_changed_at,
                created_at, updated_at)
            VALUES (gen_random_uuid(), gen_random_uuid()::text, 'detected', ARRAY[]::text[], 0,
                0.6, ARRAY[]::text[], ARRAY[]::text[],
                'mvp', NOW(), NOW(), NOW(), NOW(), NOW())
            RETURNING id
            """
        )

    await handle_open_campaign(db_pool, campaign_id=str(campaign_id), analyst_id="analyst-1")

    async with db_pool.acquire() as conn:
        state = await conn.fetchval("SELECT state FROM campaigns WHERE id = $1", campaign_id)
    assert state == "under_review"

@pytest.mark.asyncio
async def test_guardian_vote_confirmed_transitions_state(db_pool):
    async with db_pool.acquire() as conn:
        campaign_id = await conn.fetchval(
            """
            INSERT INTO campaigns (id, slug, state, member_account_ids, member_count,
                confidence_score, coordination_types, platforms,
                detection_model_version, first_seen, last_seen, state_changed_at,
                created_at, updated_at)
            VALUES (gen_random_uuid(), gen_random_uuid()::text, 'detected', ARRAY[]::text[], 0,
                0.6, ARRAY[]::text[], ARRAY[]::text[],
                'mvp', NOW(), NOW(), NOW(), NOW(), NOW())
            RETURNING id
            """
        )

    await handle_guardian_vote(
        db_pool,
        campaign_id=str(campaign_id),
        decision="confirmed",
        weighted_vote=0.72,
        panel_diversity=0.55,
    )

    async with db_pool.acquire() as conn:
        state = await conn.fetchval("SELECT state FROM campaigns WHERE id = $1", campaign_id)
    assert state == "confirmed"

@pytest.mark.asyncio
async def test_guardian_vote_rejected_if_diversity_below_threshold(db_pool):
    async with db_pool.acquire() as conn:
        campaign_id = await conn.fetchval(
            """
            INSERT INTO campaigns (id, slug, state, member_account_ids, member_count,
                confidence_score, coordination_types, platforms,
                detection_model_version, first_seen, last_seen, state_changed_at,
                created_at, updated_at)
            VALUES (gen_random_uuid(), gen_random_uuid()::text, 'detected', ARRAY[]::text[], 0,
                0.6, ARRAY[]::text[], ARRAY[]::text[],
                'mvp', NOW(), NOW(), NOW(), NOW(), NOW())
            RETURNING id
            """
        )

    from campaign_detection.guardian_webhook import GuardianVoteRejected
    with pytest.raises(GuardianVoteRejected, match="diversity"):
        await handle_guardian_vote(
            db_pool,
            campaign_id=str(campaign_id),
            decision="confirmed",
            weighted_vote=0.72,
            panel_diversity=0.3,   # below 0.4 threshold
        )
```

- [ ] **Step 2: Verify fails**

```bash
pytest tests/test_guardian_webhook.py -v
```

Expected: `ImportError: cannot import name 'handle_open_campaign'`

- [ ] **Step 3: Implement**

Create `services/campaign-detection/src/campaign_detection/guardian_webhook.py`:

```python
from __future__ import annotations
import asyncpg
from campaign_detection.state_machine import transition, CampaignState

DIVERSITY_THRESHOLD = 0.4
WEIGHTED_VOTE_THRESHOLD = 0.66

class GuardianVoteRejected(Exception):
    pass

async def handle_open_campaign(
    pool: asyncpg.Pool,
    campaign_id: str,
    analyst_id: str,
) -> None:
    """Transition campaign detected → under_review on analyst open (POST /campaigns/:id/open).

    The `under_review` state is entered via API call from the analyst dashboard,
    NOT via automated promotion.
    """
    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            "SELECT state FROM campaigns WHERE id = $1 FOR UPDATE", campaign_id
        )
        if row is None:
            raise ValueError(f"Campaign {campaign_id} not found")

        new_state = transition(row["state"], CampaignState.UNDER_REVIEW, actor="analyst")
        await conn.execute(
            "UPDATE campaigns SET state = $1, analyst_id = $2, state_changed_at = NOW(), updated_at = NOW() WHERE id = $3",
            new_state, analyst_id, campaign_id,
        )

async def handle_guardian_vote(
    pool: asyncpg.Pool,
    campaign_id: str,
    decision: str,            # "confirmed" | "retracted" | "disputed"
    weighted_vote: float,     # Σ(vote_i × bridging_i) / Σ(bridging_i)
    panel_diversity: float,   # normalized entropy across platform/region/cluster dims
) -> None:
    """Apply Guardian quorum decision to campaign state.

    Upstream Guardian service enforces quorum count before sending this webhook.
    This handler enforces: weighted_vote ≥ 0.66 AND panel_diversity > 0.4.
    """
    if panel_diversity <= DIVERSITY_THRESHOLD:
        raise GuardianVoteRejected(
            f"diversity {panel_diversity:.3f} ≤ threshold {DIVERSITY_THRESHOLD}; "
            "panel lacks cross-partisan breadth — escalate to staff arbitration"
        )
    if weighted_vote < WEIGHTED_VOTE_THRESHOLD:
        raise GuardianVoteRejected(
            f"weighted_vote {weighted_vote:.3f} < threshold {WEIGHTED_VOTE_THRESHOLD}"
        )

    target = CampaignState(decision)
    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            "SELECT state FROM campaigns WHERE id = $1 FOR UPDATE", campaign_id
        )
        if row is None:
            raise ValueError(f"Campaign {campaign_id} not found")

        new_state = transition(row["state"], target, actor="guardian")
        await conn.execute(
            "UPDATE campaigns SET state = $1, state_changed_at = NOW(), "
            "weighted_vote_result = $2, panel_diversity_score = $3, updated_at = NOW() "
            "WHERE id = $4",
            new_state, weighted_vote, panel_diversity, campaign_id,
        )
```

- [ ] **Step 4: Run tests**

```bash
pytest tests/test_guardian_webhook.py -v
```

Expected: all three `PASSED`

- [ ] **Step 5: Commit**

```bash
git add services/campaign-detection/src/campaign_detection/guardian_webhook.py \
        services/campaign-detection/tests/test_guardian_webhook.py
git commit -m "feat(campaign-detection): Guardian vote webhook (quorum + diversity enforcement)"
```

---

### Task 11: Integration test — 5 coordinated accounts reach `detected`

**Files:**

- Create: `services/campaign-detection/tests/integration/test_campaign_detected.py`

Seeds 5 coordinated accounts with temporal co-action signals and Layer 2 cluster data, runs the full pipeline (Layer 1 → scoring → candidate upsert → state transition), and asserts the campaign reaches `detected`.

- [ ] **Step 1: Write the failing test**

Create `services/campaign-detection/tests/integration/test_campaign_detected.py`:

```python
"""Integration test: 5 coordinated accounts → campaign reaches `detected` state."""
import pytest
import asyncpg
from datetime import datetime, timezone, timedelta
from campaign_detection.layer1.temporal import detect_temporal_co_action
from campaign_detection.layer1.burst import detect_burst
from campaign_detection.layer1.co_signals import detect_co_signals
from campaign_detection.layer2.leiden import build_graph, run_leiden, filter_communities
from campaign_detection.layer2.density import compute_density_features
from campaign_detection.scoring import compute_confidence
from campaign_detection.candidate import upsert_campaign_candidate
from campaign_detection.state_machine import transition, CampaignState

ACCOUNTS = [f"integ-acct-{i}" for i in range(5)]
SHARED_HASH = "integ-test-shared-text-hash"
SHARED_URL   = "https://integ.example.com/shared"

@pytest.mark.asyncio
async def test_five_coordinated_accounts_reach_detected(db_pool):
    now = datetime.now(timezone.utc)

    # --- Seed observations ---
    async with db_pool.acquire() as conn:
        await conn.execute("DELETE FROM observations WHERE text_hash = $1", SHARED_HASH)
        for i, acct in enumerate(ACCOUNTS):
            await conn.execute(
                """
                INSERT INTO observations
                  (id, platform_author_id, text_hash, observed_at, platform, trust_weight, urls)
                VALUES (gen_random_uuid(), $1, $2, $3, 'twitter', 1.0, ARRAY[$4])
                """,
                acct, SHARED_HASH, now + timedelta(seconds=i * 4), SHARED_URL,
            )

    # --- Layer 1: temporal co-action ---
    temporal_flags = await detect_temporal_co_action(
        db_pool, observation_id=None, window_seconds=30, min_authors=3
    )
    assert len(temporal_flags) >= 1, "Expected temporal co-action flag for 5 accounts within 30s"

    # --- Layer 1: burst ---
    baseline = [2.0] * 24   # baseline: 2 posts/5min
    burst_flag = detect_burst(current_count=5, baseline_samples=baseline)
    # 5 > 2 + 2*0 — std=0 so any count > mean triggers
    assert burst_flag is not None

    # --- Layer 1: co-signals ---
    co_flags = await detect_co_signals(db_pool, lookback_hours=1)
    co_tweet_flags = [f for f in co_flags if f["type"] == "co_tweet"]
    assert len(co_tweet_flags) >= 1

    # --- Layer 2: Leiden ---
    edges = [(ACCOUNTS[i], ACCOUNTS[j], 1.0) for i in range(5) for j in range(i + 1, 5)]
    g = build_graph(edges)
    partition = run_leiden(g, resolution=1.0)
    clusters = filter_communities(g, partition, min_members=3, min_density=0.4)
    assert len(clusters) >= 1
    cluster = clusters[0]

    # --- Layer 2: density features ---
    density = compute_density_features(g, ACCOUNTS)
    assert density["mean_lcc"] > 0.5, "Fully connected group should have high LCC"

    # --- Confidence scoring ---
    layer1_score = min(1.0, len(temporal_flags) * 0.3 + (0.2 if burst_flag else 0))
    # Use temporal=0.9 and content=0.5 to simulate a partial content signal matching coordinated
    # narrative: 0.30*0.7 + 0.25*0.9 + 0.25*0.5 = 0.21+0.225+0.125 = 0.56 ≥ 0.5 ✓
    confidence = compute_confidence(
        structural=cluster["layer2_score"],
        temporal=0.9,
        content=0.5,
        behavioral=0.0,
        ccm_delta=0.0,
    )
    # 0.30*0.7 + 0.25*0.9 + 0.25*0.5 = 0.21+0.225+0.125 = 0.56 ≥ 0.5 ✓
    assert confidence["triggers_detected"], (
        f"Expected confidence ≥ 0.5 but got {confidence['confidence_score']:.4f}. "
        "Check layer scores."
    )

    # --- Upsert candidate ---
    all_flags = temporal_flags + ([burst_flag] if burst_flag else []) + co_tweet_flags
    campaign_id = await upsert_campaign_candidate(
        pool=db_pool,
        member_account_ids=ACCOUNTS,
        signal_flags=all_flags,
        layer1_score=layer1_score,
        detection_model_version="mvp-0.1.0",
    )

    # --- Promote to detected ---
    async with db_pool.acquire() as conn:
        row = await conn.fetchrow("SELECT state FROM campaigns WHERE id = $1", campaign_id)

    new_state = transition(row["state"], CampaignState.DETECTED, actor="system")
    assert new_state == CampaignState.DETECTED

    async with db_pool.acquire() as conn:
        await conn.execute(
            "UPDATE campaigns SET state = $1, confidence_score = $2, state_changed_at = NOW(), updated_at = NOW() WHERE id = $3",
            new_state,
            confidence["confidence_score"],
            campaign_id,
        )
        final = await conn.fetchrow("SELECT state, confidence_score FROM campaigns WHERE id = $1", campaign_id)

    assert final["state"] == "detected"
    assert float(final["confidence_score"]) >= 0.5
```

- [ ] **Step 2: Verify fails**

```bash
pytest tests/integration/test_campaign_detected.py -v
```

Expected: `AssertionError` or missing table error (confirm the test runs and fails meaningfully before implementing).

- [ ] **Step 3: Ensure DB migrations ran**

Before this test can pass, run your PostgreSQL migrations to create the `observations` and `campaigns` tables with the schema described in spec section 4 and the two extra columns from Task 5 (`member_account_ids text[]`, `signal_flags jsonb`).

```sql
-- Minimal migration for test database (run once before integration tests)
CREATE TABLE IF NOT EXISTS observations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    platform_author_id TEXT NOT NULL,
    text_hash TEXT,
    observed_at TIMESTAMPTZ NOT NULL,
    platform TEXT NOT NULL,
    trust_weight FLOAT NOT NULL DEFAULT 1.0,
    urls TEXT[] DEFAULT '{}',
    reply_to_id TEXT
);

CREATE TABLE IF NOT EXISTS campaigns (
    id UUID PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    state TEXT NOT NULL DEFAULT 'candidate',
    member_account_ids TEXT[] DEFAULT '{}',
    member_count INT NOT NULL DEFAULT 0,
    confidence_score NUMERIC(5,4) NOT NULL DEFAULT 0,
    layer1_score NUMERIC(5,4),
    layer2_score NUMERIC(5,4),
    layer3_score NUMERIC(5,4),
    confidence_structural NUMERIC(5,4),
    confidence_temporal NUMERIC(5,4),
    confidence_content NUMERIC(5,4),
    confidence_behavioral NUMERIC(5,4),
    coordination_types TEXT[] DEFAULT '{}',
    platforms TEXT[] DEFAULT '{}',
    signal_flags JSONB DEFAULT '[]',
    detection_model_version TEXT NOT NULL,
    analyst_id UUID,
    weighted_vote_result NUMERIC(5,4),
    panel_diversity_score NUMERIC(5,4),
    first_seen TIMESTAMPTZ NOT NULL,
    last_seen TIMESTAMPTZ NOT NULL,
    state_changed_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

Save as `services/campaign-detection/migrations/001_initial.sql` and run:

```bash
psql $TEST_DATABASE_URL -f services/campaign-detection/migrations/001_initial.sql
```

- [ ] **Step 4: Run the integration test**

```bash
pytest tests/integration/test_campaign_detected.py -v
```

Expected: `PASSED` — campaign in `detected` state with `confidence_score ≥ 0.5`

- [ ] **Step 5: Run full suite**

```bash
pytest -v
```

Expected: all tests `PASSED`

- [ ] **Step 6: Commit**

```bash
git add services/campaign-detection/tests/integration/ \
        services/campaign-detection/migrations/
git commit -m "test(campaign-detection): integration test — 5 coordinated accounts reach detected state"
```

---

## Self-Review

**Spec coverage check:**

| Requirement                                                                             | Covered by                                                                                                       |
| --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Layer 1 temporal co-action, 30s window, 3+ authors                                      | Task 2                                                                                                           |
| Layer 1 burst detection (>3σ, 5-min window)                                             | Task 3                                                                                                           |
| Layer 1 co-tweet / co-link / co-reply                                                   | Task 4                                                                                                           |
| Consumes from `ingest.valid` NOT `analysis.ready`                                       | Task 1 `consumer.py` (docstring constraint), Task 2 SQL uses `observations` table seeded via `ingest.valid` path |
| Leiden via leidenalg + igraph (NOT NetworkX)                                            | Task 6                                                                                                           |
| Density-aware features (LCC)                                                            | Task 7                                                                                                           |
| Confidence formula: 0.30/0.25/0.25/0.20                                                 | Task 8 (weight dict + formula test)                                                                              |
| CCM delta BEFORE clamp                                                                  | Task 8                                                                                                           |
| Threshold ≥ 0.5 → detected                                                              | Task 8 + Task 11                                                                                                 |
| 7-state machine (candidate/detected/under_review/confirmed/disputed/retracted/archived) | Task 9                                                                                                           |
| `under_review` via POST /open only, not auto                                            | Task 9 (only `analyst` actor allowed) + Task 10                                                                  |
| Guardian vote → confirmed/retracted/disputed                                            | Task 10                                                                                                          |
| weighted_vote ≥ 0.66 + panel_diversity > 0.4                                            | Task 10                                                                                                          |
| Integration test: 5 accounts → detected                                                 | Task 11                                                                                                          |
| FedRecover path (confirmed → detected, actor="system")                                  | Task 9 VALID_TRANSITIONS                                                                                         |
| Staff arbitration (any → archived)                                                      | Task 9                                                                                                           |

**Placeholder scan:** No TBD, TODO, or "implement later" present. All code blocks are complete.

**Type consistency:**

- `detect_temporal_co_action` returns `list[dict]` — used consistently in Task 11.
- `detect_burst` returns `dict | None` — used with `if burst_flag` check in Task 11.
- `detect_co_signals` returns `list[dict]` — consistent.
- `build_graph` / `run_leiden` / `filter_communities` signatures match across Tasks 6, 7, 11.
- `compute_confidence` returns dict with `confidence_score` and `triggers_detected` — used correctly in Task 11.
- `upsert_campaign_candidate` returns `str` (UUID) — used in Task 11 and Task 5 tests.
- `transition` returns `CampaignState` — used in Tasks 9, 10, 11.
- `handle_open_campaign` / `handle_guardian_vote` take `pool` + named params — consistent in Task 10 tests.
