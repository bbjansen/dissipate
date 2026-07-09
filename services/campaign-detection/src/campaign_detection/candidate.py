from __future__ import annotations
import uuid
import json
from datetime import datetime, timedelta, timezone
from typing import Any
import asyncpg

# A hashtag/URL-similarity merge only applies when the existing campaign is
# still temporally active — otherwise a current cluster gets folded into a
# days-old campaign that merely shares a hashtag.
_MERGE_OVERLAP_WINDOW = timedelta(hours=24)


def _jaccard(a: set[str], b: set[str]) -> float:
    if not a and not b:
        return 1.0
    union = a | b
    return len(a & b) / len(union)


FIND_OPEN_SQL = """
SELECT id, member_account_ids, primary_hashtags, primary_urls,
       first_seen, last_seen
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
    primary_hashtags: list[str] | None = None,
    primary_urls: list[str] | None = None,
    hashtag_jaccard_threshold: float = 0.5,
    url_jaccard_threshold: float = 0.5,
) -> str:
    """Insert a new candidate campaign or merge into an existing open campaign.

    Returns the campaign UUID (new or merged).
    """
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

            # New: hashtag/URL cluster similarity — only when the existing
            # campaign is still active (last activity within the merge window).
            last_seen = row["last_seen"]
            has_temporal_overlap = (
                last_seen is not None
                and (datetime.now(timezone.utc) - last_seen) < _MERGE_OVERLAP_WINDOW
            )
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
