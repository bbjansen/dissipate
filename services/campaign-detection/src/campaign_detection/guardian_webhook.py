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
            "SELECT state FROM cd_campaigns WHERE id = $1 FOR UPDATE", campaign_id
        )
        if row is None:
            raise ValueError(f"Campaign {campaign_id} not found")

        new_state = transition(row["state"], CampaignState.UNDER_REVIEW, actor="analyst")
        await conn.execute(
            "UPDATE cd_campaigns SET state = $1, analyst_id = $2, state_changed_at = NOW(), updated_at = NOW() WHERE id = $3",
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
    This handler enforces: weighted_vote >= 0.66 AND panel_diversity > 0.4.
    """
    if panel_diversity <= DIVERSITY_THRESHOLD:
        raise GuardianVoteRejected(
            f"diversity {panel_diversity:.3f} <= threshold {DIVERSITY_THRESHOLD}; "
            "panel lacks cross-partisan breadth — escalate to staff arbitration"
        )
    if weighted_vote < WEIGHTED_VOTE_THRESHOLD:
        raise GuardianVoteRejected(
            f"weighted_vote {weighted_vote:.3f} < threshold {WEIGHTED_VOTE_THRESHOLD}"
        )

    target = CampaignState(decision)
    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            "SELECT state FROM cd_campaigns WHERE id = $1 FOR UPDATE", campaign_id
        )
        if row is None:
            raise ValueError(f"Campaign {campaign_id} not found")

        new_state = transition(row["state"], target, actor="guardian")
        await conn.execute(
            "UPDATE cd_campaigns SET state = $1, state_changed_at = NOW(), "
            "weighted_vote_result = $2, panel_diversity_score = $3, updated_at = NOW() "
            "WHERE id = $4",
            new_state, weighted_vote, panel_diversity, campaign_id,
        )
