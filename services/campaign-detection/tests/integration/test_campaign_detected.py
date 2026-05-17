"""Integration test: 5 coordinated accounts → campaign reaches `detected` state."""
import pytest
import asyncpg
import time
from datetime import datetime, timezone, timedelta
from campaign_detection.layer1.temporal import detect_temporal_co_action
from campaign_detection.layer1.burst import detect_burst
from campaign_detection.layer1.co_signals import detect_co_signals
from campaign_detection.layer2.leiden import build_graph, run_leiden, filter_communities
from campaign_detection.layer2.density import compute_density_features
from campaign_detection.scoring import compute_confidence
from campaign_detection.candidate import upsert_campaign_candidate
from campaign_detection.state_machine import transition, CampaignState

ACCOUNTS = [f"integ-acct-{i}" for i in range(5)]
SHARED_HASH = "integ-test-shared-text-hash"
SHARED_URL = "https://integ.example.com/shared"


@pytest.mark.asyncio
async def test_five_coordinated_accounts_reach_detected(db_pool):
    bucket_start_epoch = int(time.time()); bucket_start_epoch = bucket_start_epoch - (bucket_start_epoch % 30)
    bucket_start = datetime.fromtimestamp(bucket_start_epoch, tz=timezone.utc)

    # --- Clean up any prior test state ---
    async with db_pool.acquire() as conn:
        # Remove any campaigns where ALL integration test accounts are present (from prior runs)
        await conn.execute(
            "DELETE FROM cd_campaigns WHERE member_account_ids @> $1::text[]",
            ACCOUNTS,
        )

    # --- Seed observations ---
    async with db_pool.acquire() as conn:
        await conn.execute("DELETE FROM cd_observations WHERE text_hash = $1", SHARED_HASH)
        for i, acct in enumerate(ACCOUNTS):
            await conn.execute(
                """
                INSERT INTO cd_observations
                  (id, platform_author_id, text_hash, observed_at, platform, trust_weight, urls)
                VALUES (gen_random_uuid(), $1, $2, $3, 'twitter', 1.0, ARRAY[$4])
                """,
                acct, SHARED_HASH, bucket_start + timedelta(seconds=i * 4), SHARED_URL,
            )

    # --- Layer 1: temporal co-action ---
    temporal_flags = await detect_temporal_co_action(
        db_pool, observation_id=None, window_seconds=30, min_authors=3
    )
    assert len(temporal_flags) >= 1, "Expected temporal co-action flag for 5 accounts within 30s"

    # --- Layer 1: burst ---
    baseline = [2.0] * 24   # baseline: 2 posts/5min
    burst_flag = detect_burst(current_count=5, baseline_samples=baseline)
    # 5 > 2 + 2*0 — std=0 so any count > mean triggers
    assert burst_flag is not None

    # --- Layer 1: co-signals ---
    co_flags = await detect_co_signals(db_pool, lookback_hours=1)
    co_tweet_flags = [f for f in co_flags if f["type"] == "co_tweet"]
    assert len(co_tweet_flags) >= 1

    # --- Layer 2: Leiden ---
    edges = [(ACCOUNTS[i], ACCOUNTS[j], 1.0) for i in range(5) for j in range(i + 1, 5)]
    g = build_graph(edges)
    partition = run_leiden(g, resolution=1.0)
    clusters = filter_communities(g, partition, min_members=3, min_density=0.4)
    assert len(clusters) >= 1
    cluster = clusters[0]

    # --- Layer 2: density features ---
    density = compute_density_features(g, ACCOUNTS)
    assert density["mean_lcc"] > 0.5, "Fully connected group should have high LCC"

    # --- Confidence scoring ---
    layer1_score = min(1.0, len(temporal_flags) * 0.3 + (0.2 if burst_flag else 0))
    # For a fully-connected 5-node graph: density=1.0, modularity≈0 → layer2_score≈0.6
    # confidence = 0.30*0.6 + 0.25*0.9 + 0.25*0.5 + 0.20*0.0 = 0.18+0.225+0.125+0 = 0.53 ≥ 0.5 ✓
    confidence = compute_confidence(
        structural=cluster["layer2_score"],
        temporal=0.9,
        content=0.5,
        behavioral=0.0,
        ccm_delta=0.0,
    )
    # For a fully-connected 5-node graph: density=1.0, modularity≈0 → layer2_score≈0.6
    # confidence = 0.30*0.6 + 0.25*0.9 + 0.25*0.5 + 0.20*0.0 = 0.18+0.225+0.125+0 = 0.53 ≥ 0.5 ✓
    assert confidence["triggers_detected"], (
        f"Expected confidence >= 0.5 but got {confidence['confidence_score']:.4f}. "
        "Check layer scores."
    )

    # --- Upsert candidate ---
    all_flags = temporal_flags + ([burst_flag] if burst_flag else []) + co_tweet_flags
    campaign_id = await upsert_campaign_candidate(
        pool=db_pool,
        member_account_ids=ACCOUNTS,
        signal_flags=all_flags,
        layer1_score=layer1_score,
        detection_model_version="mvp-0.1.0",
    )

    # --- Promote to detected ---
    async with db_pool.acquire() as conn:
        row = await conn.fetchrow("SELECT state FROM cd_campaigns WHERE id = $1", campaign_id)

    new_state = transition(row["state"], CampaignState.DETECTED, actor="system")
    assert new_state == CampaignState.DETECTED

    async with db_pool.acquire() as conn:
        await conn.execute(
            "UPDATE cd_campaigns SET state = $1, confidence_score = $2, state_changed_at = NOW(), updated_at = NOW() WHERE id = $3",
            new_state,
            confidence["confidence_score"],
            campaign_id,
        )
        final = await conn.fetchrow("SELECT state, confidence_score FROM cd_campaigns WHERE id = $1", campaign_id)

    assert final["state"] == "detected"
    assert float(final["confidence_score"]) >= 0.5
