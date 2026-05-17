import pytest
from unittest.mock import AsyncMock, patch
from campaign_detection.guardian_webhook import handle_open_campaign, handle_guardian_vote


@pytest.mark.asyncio
async def test_open_transitions_detected_to_under_review(db_pool):
    # Seed a detected campaign
    async with db_pool.acquire() as conn:
        campaign_id = await conn.fetchval(
            """
            INSERT INTO cd_campaigns (id, slug, state, member_account_ids, member_count,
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
        state = await conn.fetchval("SELECT state FROM cd_campaigns WHERE id = $1", campaign_id)
    assert state == "under_review"


@pytest.mark.asyncio
async def test_guardian_vote_confirmed_transitions_state(db_pool):
    async with db_pool.acquire() as conn:
        campaign_id = await conn.fetchval(
            """
            INSERT INTO cd_campaigns (id, slug, state, member_account_ids, member_count,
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
        state = await conn.fetchval("SELECT state FROM cd_campaigns WHERE id = $1", campaign_id)
    assert state == "confirmed"


@pytest.mark.asyncio
async def test_guardian_vote_rejected_if_diversity_below_threshold(db_pool):
    async with db_pool.acquire() as conn:
        campaign_id = await conn.fetchval(
            """
            INSERT INTO cd_campaigns (id, slug, state, member_account_ids, member_count,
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
