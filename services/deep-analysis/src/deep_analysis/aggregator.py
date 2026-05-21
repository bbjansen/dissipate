"""Data aggregation for Tier 2 deep analysis."""
from __future__ import annotations
from typing import Any
import asyncpg


async def aggregate_account_data(pool: asyncpg.Pool, platform_author_id: str) -> dict[str, Any]:
    """Aggregate all data for a high-coordination account."""
    async with pool.acquire() as conn:
        # Recent observations by this author
        obs_rows = await conn.fetch("""
            SELECT observation_id, obs_type, text_excerpt, language, hashtags, urls,
                   likes, reposts, replies, views,
                   narrative_domain, narrative_topic, emotional_valence, tone_labels,
                   manipulation_tactics, scam_indicators, threat_level,
                   language_quality, coordination_hints, source_app
            FROM observations
            WHERE platform_author_id = $1 AND deleted_at IS NULL
            ORDER BY observed_at DESC LIMIT 50
        """, platform_author_id)

        # Edges involving this author
        edge_rows = await conn.fetch("""
            SELECT edge_type, weight, source_platform_author_id, target_platform_author_id
            FROM edges
            WHERE source_platform_author_id = $1 OR target_platform_author_id = $1
            ORDER BY weight DESC LIMIT 100
        """, platform_author_id)

        # Connected accounts
        peer_ids = set()
        for e in edge_rows:
            peer_ids.add(e["source_platform_author_id"])
            peer_ids.add(e["target_platform_author_id"])
        peer_ids.discard(platform_author_id)

        account_rows = await conn.fetch("""
            SELECT platform_author_id, automation_score, coordination_score,
                   observation_count, platform
            FROM accounts
            WHERE platform_author_id = ANY($1::text[])
            ORDER BY coordination_score DESC NULLS LAST LIMIT 20
        """, list(peer_ids)[:50])

    return _build_context(
        trigger_info=f"High coordination score for account {platform_author_id[:16]}...",
        obs_rows=obs_rows,
        edge_rows=edge_rows,
        account_rows=account_rows,
    )


async def aggregate_campaign_data(pool: asyncpg.Pool, campaign_id: str) -> dict[str, Any]:
    """Aggregate all data for a detected campaign."""
    async with pool.acquire() as conn:
        # Campaign metadata
        campaign = await conn.fetchrow("""
            SELECT name, slug, status, coordination_score, account_count,
                   platforms, coordination_types, first_activity_at, last_activity_at
            FROM campaigns WHERE campaign_id = $1
        """, campaign_id)

        # Member observations via campaign_observations junction
        obs_rows = await conn.fetch("""
            SELECT o.observation_id, o.obs_type, o.text_excerpt, o.language, o.hashtags, o.urls,
                   o.likes, o.reposts, o.replies, o.views,
                   o.narrative_domain, o.narrative_topic, o.emotional_valence, o.tone_labels,
                   o.manipulation_tactics, o.scam_indicators, o.threat_level,
                   o.language_quality, o.coordination_hints, o.source_app,
                   o.platform_author_id
            FROM campaign_observations co
            JOIN observations o ON o.observation_id = co.observation_id
            WHERE co.campaign_id = $1 AND o.deleted_at IS NULL
            ORDER BY o.observed_at DESC LIMIT 100
        """, campaign_id)

        # Internal edges between campaign members
        member_ids = list({r["platform_author_id"] for r in obs_rows})
        edge_rows = await conn.fetch("""
            SELECT edge_type, weight, source_platform_author_id, target_platform_author_id
            FROM edges
            WHERE source_platform_author_id = ANY($1::text[])
              AND target_platform_author_id = ANY($1::text[])
            ORDER BY weight DESC LIMIT 200
        """, member_ids)

        # Member account scores
        account_rows = await conn.fetch("""
            SELECT platform_author_id, automation_score, coordination_score,
                   observation_count, platform
            FROM accounts
            WHERE platform_author_id = ANY($1::text[])
            ORDER BY coordination_score DESC NULLS LAST
        """, member_ids)

    campaign_info = dict(campaign) if campaign else {}
    trigger_info = (
        f"Campaign '{campaign_info.get('name', campaign_id[:8])}' promoted to detected. "
        f"Score: {campaign_info.get('coordination_score', 0)}, "
        f"Accounts: {campaign_info.get('account_count', 0)}, "
        f"Platforms: {campaign_info.get('platforms', [])}"
    )

    return _build_context(
        trigger_info=trigger_info,
        obs_rows=obs_rows,
        edge_rows=edge_rows,
        account_rows=account_rows,
    )


def _build_context(
    trigger_info: str,
    obs_rows: list,
    edge_rows: list,
    account_rows: list,
) -> dict[str, Any]:
    """Format aggregated data into prompt context."""
    # Observations summary
    obs_lines = []
    enrichment_signals: dict[str, int] = {}
    for o in obs_rows[:30]:
        excerpt = (o.get("text_excerpt") or "")[:120]
        obs_lines.append(f"- [{o['obs_type']}] {excerpt}")
        # Aggregate enrichment signals
        domain = o.get("narrative_domain")
        if domain and domain != "none":
            enrichment_signals[f"domain:{domain}"] = enrichment_signals.get(f"domain:{domain}", 0) + 1
        topic = o.get("narrative_topic")
        if topic and topic != "none":
            enrichment_signals[f"topic:{topic}"] = enrichment_signals.get(f"topic:{topic}", 0) + 1
        for tactic in (o.get("manipulation_tactics") or []):
            if tactic != "none":
                enrichment_signals[f"manipulation:{tactic}"] = enrichment_signals.get(f"manipulation:{tactic}", 0) + 1
        for scam in (o.get("scam_indicators") or []):
            if scam != "none":
                enrichment_signals[f"scam:{scam}"] = enrichment_signals.get(f"scam:{scam}", 0) + 1
        threat = o.get("threat_level")
        if threat and threat != "none":
            enrichment_signals[f"threat:{threat}"] = enrichment_signals.get(f"threat:{threat}", 0) + 1
        for hint in (o.get("coordination_hints") or []):
            if hint != "none":
                enrichment_signals[f"coord:{hint}"] = enrichment_signals.get(f"coord:{hint}", 0) + 1

    # Edge summary
    edge_types: dict[str, int] = {}
    for e in edge_rows:
        t = e["edge_type"]
        edge_types[t] = edge_types.get(t, 0) + 1
    edge_summary = ", ".join(f"{t}: {c}" for t, c in sorted(edge_types.items(), key=lambda x: -x[1]))

    # Account summary
    acc_lines = []
    for a in account_rows[:15]:
        author_id = a.get('platform_author_id') or 'unknown'
        auto = a.get('automation_score') or 0
        coord = a.get('coordination_score') or 0
        obs = a.get('observation_count') or 0
        acc_lines.append(
            f"- {author_id[:16]}... "
            f"auto={auto:.2f} "
            f"coord={coord:.2f} "
            f"obs={obs}"
        )

    # Enrichment signal summary
    enrichment_lines = [f"- {k}: {v} occurrences" for k, v in sorted(enrichment_signals.items(), key=lambda x: -x[1])[:15]]

    # Collect observation IDs for cache keying
    observation_ids = sorted(str(o.get("observation_id", "")) for o in obs_rows if o.get("observation_id"))

    return {
        "trigger_info": trigger_info,
        "observation_count": len(obs_rows),
        "observation_ids": observation_ids,
        "observations_summary": "\n".join(obs_lines[:30]) or "No observations",
        "edge_count": len(edge_rows),
        "edge_summary": edge_summary or "No edges",
        "account_count": len(account_rows),
        "account_summary": "\n".join(acc_lines) or "No accounts",
        "enrichment_summary": "\n".join(enrichment_lines) or "No enrichment signals detected",
    }
