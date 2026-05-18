import uuid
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
        row = await conn.fetchrow("SELECT state, member_count FROM cd_campaigns WHERE id = $1", campaign_id)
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


@pytest.mark.asyncio
async def test_merge_on_hashtag_similarity(db_pool):
    """Campaigns with similar hashtag sets should merge even if account sets differ."""
    # Create an existing campaign with hashtags
    existing_id = str(uuid.uuid4())
    async with db_pool.acquire() as conn:
        await conn.execute("DELETE FROM cd_campaigns WHERE slug LIKE 'htag-merge-%'")
        await conn.execute(
            """INSERT INTO cd_campaigns
               (id, slug, state, member_account_ids, member_count,
                layer1_score, confidence_score, detection_model_version,
                primary_hashtags, first_seen, last_seen)
            VALUES ($1, $2, 'candidate', $3, 2, 0.5, 0.5, 'test',
                    $4, NOW() - INTERVAL '2 hours', NOW())""",
            existing_id, "htag-merge-1",
            ["acct-A", "acct-B"],
            ["ElectionFraud", "StopTheSteal", "VoteRed"],
        )

    # New candidate with different accounts but overlapping hashtags
    result_id = await upsert_campaign_candidate(
        db_pool,
        member_account_ids=["acct-X", "acct-Y"],  # completely different accounts
        signal_flags=[{"type": "co_hashtag_variant", "confidence": 0.5}],
        layer1_score=0.5,
        detection_model_version="test",
        primary_hashtags=["ElectionFraud", "StopTheSteal", "VoteBlue"],  # 2/4 Jaccard overlap
    )

    # Should merge into existing campaign (hashtag Jaccard > 0.5 threshold)
    assert result_id == existing_id
