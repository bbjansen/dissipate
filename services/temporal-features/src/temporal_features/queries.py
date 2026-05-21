# SPDX-License-Identifier: AGPL-3.0-only
"""SQL queries for the TemporalFeatureWorker.

All queries use parameterised placeholders ($1, $2, ...).

Performance note: FETCH_POSTING_TIMESTAMPS benefits from a composite index
on (platform_author_id, platform, deleted_at, observed_at). Without it the
query falls back to a sequential scan on the observations table.

Recommended migration:
    CREATE INDEX CONCURRENTLY IF NOT EXISTS
        ix_observations_author_platform_deleted_observed
    ON observations (platform_author_id, platform, deleted_at, observed_at DESC);
"""

FETCH_OBSERVATION_AUTHOR = """
SELECT platform_author_id, platform, observed_at
FROM observations
WHERE observation_id = $1
  AND deleted_at IS NULL
"""

FETCH_POSTING_TIMESTAMPS = """
SELECT observed_at
FROM observations
WHERE platform_author_id = $1
  AND platform = $2
  AND deleted_at IS NULL
ORDER BY observed_at DESC
LIMIT $3
"""

UPDATE_ACCOUNT_TEMPORAL = """
UPDATE accounts
SET posting_regularity  = $2,
    avg_post_interval_s = $3,
    burst_score         = $4,
    entropy             = $5,
    cascade_depth_avg   = $6,
    cascade_speed_avg   = $7,
    last_seen_at        = $8,
    updated_at          = NOW()
WHERE platform_author_id = $1
"""

FETCH_CASCADE_OBSERVATIONS = """
SELECT observation_id, platform_author_id, repost_of_id,
       platform_post_id, observed_at
FROM observations
WHERE platform_author_id = $1
  AND platform = $2
  AND deleted_at IS NULL
ORDER BY observed_at DESC
LIMIT $3
"""

FETCH_REPOST_ORIGINS = """
SELECT platform_post_id, platform_author_id, observed_at
FROM observations
WHERE platform_post_id = ANY($1)
  AND deleted_at IS NULL
"""
