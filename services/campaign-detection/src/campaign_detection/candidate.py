from __future__ import annotations
import uuid
import json
from typing import Any
import asyncpg


def _jaccard(a: set[str], b: set[str]) -> float:
    if not a and not b:
        return 1.0
    union = a | b
    return len(a & b) / len(union)


FIND_OPEN_SQL = """
SELECT id, member_account_ids
FROM cd_campaigns
WHERE state IN ('candidate', 'detected')
ORDER BY created_at DESC
LIMIT 200
"""

INSERT_SQL = """
INSERT INTO cd_campaigns (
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
UPDATE cd_campaigns
SET member_account_ids = (
        SELECT ARRAY(SELECT DISTINCT e FROM unnest(member_account_ids || $2::text[]) AS e)
    ),
    member_count = (
        SELECT COUNT(DISTINCT e) FROM unnest(member_account_ids || $2::text[]) AS e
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
