# SPDX-License-Identifier: AGPL-3.0-only
"""Shield graph matching — resolves which users are affected by an alert.

For score_update alerts: looks up entity_id in user_graph.target_author_id.
For campaign_detected alerts: fetches campaign member IDs from cd_campaigns,
then cross-references against user_graph. Aggregates per-user when multiple
campaign members appear in the same user's graph.
"""
from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass, field
from typing import Optional

import asyncpg
import structlog

from .models import IncomingAlert

log = structlog.get_logger()

# ── SQL Queries ──────────────────────────────────────────────────────────────

# Reverse lookup: which users have this entity in their graph?
USERS_BY_TARGET_SQL = """
SELECT user_id, relationship
FROM user_graph
WHERE target_author_id = $1
"""

# Fetch campaign members and cross-reference user graphs in a single query
CAMPAIGN_GRAPH_MATCHES_SQL = """
SELECT ug.user_id, ug.target_author_id, ug.relationship
FROM cd_campaigns c
JOIN LATERAL unnest(c.member_account_ids) AS mid(account_id) ON TRUE
JOIN user_graph ug ON ug.target_author_id = mid.account_id
WHERE c.id = $1::uuid
"""


# ── Match Result ─────────────────────────────────────────────────────────────

@dataclass
class MatchResult:
    """A single user matched by an alert."""

    user_id: str
    relationship: str
    shield_alert_type: str
    campaign_member_count: int = 0
    matched_entity_ids: list[str] = field(default_factory=list)


# ── Relationship → Shield alert type mapping ─────────────────────────────────

_SCORE_UPDATE_RELATIONSHIP_MAP = {
    "follows": "shield_bot_follower",
    "followed_by": "shield_new_threat_follower",
    "interaction": "shield_suspicious_interaction",
}


class ShieldMatcher:
    """Matches incoming alerts against user social graphs."""

    def __init__(self, pool: asyncpg.Pool) -> None:
        self._pool = pool

    async def match(self, alert: IncomingAlert) -> list[MatchResult]:
        """Route to the appropriate matching strategy based on alert_type."""
        if alert.alert_type == "score_update":
            return await self._match_score_update(alert)
        elif alert.alert_type == "campaign_detected":
            return await self._match_campaign(alert)
        else:
            log.debug("matcher.unknown_alert_type", alert_type=alert.alert_type)
            return []

    async def _match_score_update(self, alert: IncomingAlert) -> list[MatchResult]:
        """Match a score_update alert against user_graph by target_author_id."""
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(USERS_BY_TARGET_SQL, alert.entity_id)

        results = []
        for row in rows:
            relationship = row["relationship"]
            shield_type = _SCORE_UPDATE_RELATIONSHIP_MAP.get(
                relationship, "shield_suspicious_interaction"
            )
            results.append(MatchResult(
                user_id=row["user_id"],
                relationship=relationship,
                shield_alert_type=shield_type,
            ))

        log.info(
            "matcher.score_update",
            entity_id=alert.entity_id,
            matched_users=len(results),
        )
        return results

    async def _match_campaign(self, alert: IncomingAlert) -> list[MatchResult]:
        """Match a campaign_detected alert by cross-referencing campaign members."""
        campaign_id = alert.entity_id
        if alert.campaign and "campaign_id" in alert.campaign:
            campaign_id = alert.campaign["campaign_id"]

        async with self._pool.acquire() as conn:
            rows = await conn.fetch(CAMPAIGN_GRAPH_MATCHES_SQL, campaign_id)

        if not rows:
            log.info("matcher.campaign_no_matches", campaign_id=campaign_id)
            return []

        # Aggregate: group by user_id — count how many campaign members are in each user's graph
        user_matches: dict[str, list[dict]] = defaultdict(list)
        for row in rows:
            user_matches[row["user_id"]].append({
                "target_author_id": row["target_author_id"],
                "relationship": row["relationship"],
            })

        results = []
        for user_id, entries in user_matches.items():
            # Use the first relationship for the match; all entries are campaign exposure
            primary_relationship = entries[0]["relationship"]
            results.append(MatchResult(
                user_id=user_id,
                relationship=primary_relationship,
                shield_alert_type="shield_campaign_exposure",
                campaign_member_count=len(entries),
                matched_entity_ids=[e["target_author_id"] for e in entries],
            ))

        total_unique_members = len({row["target_author_id"] for row in rows})
        log.info(
            "matcher.campaign",
            campaign_id=campaign_id,
            total_members=total_unique_members,
            matched_users=len(results),
        )
        return results
