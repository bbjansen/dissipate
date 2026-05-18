# SPDX-License-Identifier: AGPL-3.0-only
"""SQL queries for the TemporalFeatureWorker.

All queries use parameterised placeholders ($1, $2, ...).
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
    last_seen_at        = $5,
    updated_at          = NOW()
WHERE platform_author_id = $1
"""
