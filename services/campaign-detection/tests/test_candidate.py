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
