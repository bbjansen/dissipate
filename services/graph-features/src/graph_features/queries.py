# SPDX-License-Identifier: AGPL-3.0-only
"""SQL queries for the GraphFeatureWorker.

All queries use parameterised placeholders ($1, $2, ...).
"""

FETCH_OBSERVATION = """
SELECT
    observation_id,
    platform,
    platform_author_id,
    platform_post_id,
    observed_at,
    obs_type,
    reply_to_id,
    repost_of_id,
    cascade_depth,
    cascade_root_id,
    hashtags,
    urls
FROM observations
WHERE observation_id = $1
  AND deleted_at IS NULL
"""

FETCH_REPLY_TARGET_AUTHOR = """
SELECT platform_author_id
FROM observations
WHERE platform_post_id = $1
  AND platform = $2
  AND deleted_at IS NULL
LIMIT 1
"""

FETCH_REPOST_SOURCE_AUTHOR = """
SELECT platform_author_id
FROM observations
WHERE platform_post_id = $1
  AND platform = $2
  AND deleted_at IS NULL
LIMIT 1
"""

FETCH_CASCADE_ROOT_AUTHOR = """
SELECT platform_author_id
FROM observations
WHERE observation_id = $1
  AND deleted_at IS NULL
LIMIT 1
"""

FETCH_CO_TIMING = """
SELECT DISTINCT platform_author_id
FROM observations
WHERE platform = $1
  AND observed_at BETWEEN $2 AND $3
  AND platform_author_id != $4
  AND deleted_at IS NULL
LIMIT 50
"""

FETCH_CO_URL = """
SELECT DISTINCT o2.platform_author_id
FROM observations o2
WHERE o2.platform = $1
  AND o2.observed_at BETWEEN $2 AND $3
  AND o2.platform_author_id != $4
  AND o2.urls && $5
  AND o2.deleted_at IS NULL
LIMIT 50
"""

FETCH_CO_HASHTAG = """
SELECT DISTINCT o2.platform_author_id
FROM observations o2
WHERE o2.platform = $1
  AND o2.observed_at BETWEEN $2 AND $3
  AND o2.platform_author_id != $4
  AND o2.hashtags && $5
  AND o2.deleted_at IS NULL
LIMIT 50
"""

UPSERT_EDGE = """
INSERT INTO edges (
    source_platform_author_id,
    target_platform_author_id,
    platform,
    edge_type,
    weight,
    window_start,
    window_end
) VALUES ($1, $2, $3, $4, $5, $6, $7)
ON CONFLICT DO NOTHING
"""
