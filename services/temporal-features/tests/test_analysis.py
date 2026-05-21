# SPDX-License-Identifier: AGPL-3.0-only
"""Tests for temporal analysis functions including cascade metrics."""
from __future__ import annotations

from datetime import datetime, timezone

import pytest

from temporal_features.analysis import (
    compute_avg_interval,
    compute_cascade_metrics,
    compute_interval_entropy,
    compute_interval_zscore,
    compute_intervals,
    compute_posting_regularity,
    detect_bursts,
)


# ---------------------------------------------------------------------------
# compute_intervals
# ---------------------------------------------------------------------------

class TestComputeIntervals:
    def test_empty(self):
        assert compute_intervals([]) == []

    def test_single(self):
        ts = [datetime(2025, 1, 1, tzinfo=timezone.utc)]
        assert compute_intervals(ts) == []

    def test_two_timestamps(self):
        ts = [
            datetime(2025, 1, 1, 0, 0, 0, tzinfo=timezone.utc),
            datetime(2025, 1, 1, 0, 1, 0, tzinfo=timezone.utc),
        ]
        assert compute_intervals(ts) == [60.0]

    def test_multiple(self):
        ts = [
            datetime(2025, 1, 1, 0, 0, 0, tzinfo=timezone.utc),
            datetime(2025, 1, 1, 0, 5, 0, tzinfo=timezone.utc),
            datetime(2025, 1, 1, 0, 8, 0, tzinfo=timezone.utc),
        ]
        intervals = compute_intervals(ts)
        assert intervals == [300.0, 180.0]


# ---------------------------------------------------------------------------
# compute_interval_entropy
# ---------------------------------------------------------------------------

class TestComputeIntervalEntropy:
    def test_empty(self):
        assert compute_interval_entropy([]) == 0.0

    def test_uniform_intervals(self):
        # All same interval -> low entropy (all mass in one bin)
        intervals = [60.0] * 100
        ent = compute_interval_entropy(intervals)
        assert ent == 0.0

    def test_varied_intervals(self):
        # Wide spread of intervals -> higher entropy
        intervals = [float(i * 10) for i in range(1, 101)]
        ent = compute_interval_entropy(intervals)
        assert ent > 1.0


# ---------------------------------------------------------------------------
# compute_interval_zscore
# ---------------------------------------------------------------------------

class TestComputeIntervalZscore:
    def test_insufficient_data(self):
        assert compute_interval_zscore(10.0, [5.0, 15.0]) == 0.0

    def test_normal_interval(self):
        intervals = [60.0, 65.0, 55.0, 70.0, 50.0]
        z = compute_interval_zscore(60.0, intervals)
        assert abs(z) < 1.0

    def test_outlier_interval(self):
        intervals = [60.0, 62.0, 58.0, 61.0, 59.0]
        z = compute_interval_zscore(600.0, intervals)
        assert z > 2.0


# ---------------------------------------------------------------------------
# compute_posting_regularity
# ---------------------------------------------------------------------------

class TestComputePostingRegularity:
    def test_empty(self):
        assert compute_posting_regularity([]) == 0.0

    def test_perfectly_regular(self):
        intervals = [60.0] * 50
        assert compute_posting_regularity(intervals) == 1.0

    def test_irregular(self):
        intervals = [1.0, 1000.0, 2.0, 5000.0, 3.0]
        reg = compute_posting_regularity(intervals)
        assert 0.0 < reg < 0.5


# ---------------------------------------------------------------------------
# compute_avg_interval
# ---------------------------------------------------------------------------

class TestComputeAvgInterval:
    def test_empty(self):
        assert compute_avg_interval([]) == 0

    def test_simple(self):
        assert compute_avg_interval([60.0, 120.0]) == 90


# ---------------------------------------------------------------------------
# detect_bursts
# ---------------------------------------------------------------------------

class TestDetectBursts:
    def test_no_burst(self):
        # Posts spread far apart
        ts = [
            datetime(2025, 1, 1, i, 0, 0, tzinfo=timezone.utc)
            for i in range(10)
        ]
        score = detect_bursts(ts, burst_count=5, burst_window_s=60)
        assert score == 0.0

    def test_insufficient_timestamps(self):
        ts = [datetime(2025, 1, 1, tzinfo=timezone.utc)]
        assert detect_bursts(ts) == 0.0


# ---------------------------------------------------------------------------
# compute_cascade_metrics
# ---------------------------------------------------------------------------

def _ts(minute: int) -> datetime:
    """Helper to build timestamps at a given minute offset."""
    return datetime(2025, 6, 1, 12, minute, 0, tzinfo=timezone.utc)


class TestComputeCascadeMetrics:
    def test_no_reposts(self):
        """No repost_of_id means no cascade data."""
        obs = [
            {
                "observation_id": "a1",
                "platform_author_id": "user1",
                "repost_of_id": None,
                "platform_post_id": "post1",
                "observed_at": _ts(0),
            },
        ]
        result = compute_cascade_metrics(obs, [])
        assert result == {"cascade_depth_avg": 0.0, "cascade_speed_avg": 0.0}

    def test_single_repost(self):
        """One repost of an origin post -> depth 1."""
        obs = [
            {
                "observation_id": "a1",
                "platform_author_id": "user1",
                "repost_of_id": "orig1",
                "platform_post_id": "repost1",
                "observed_at": _ts(5),
            },
        ]
        origins = [
            {
                "platform_post_id": "orig1",
                "platform_author_id": "author_orig",
                "observed_at": _ts(0),
            },
        ]
        result = compute_cascade_metrics(obs, origins)
        assert result["cascade_depth_avg"] == 1.0
        assert result["cascade_speed_avg"] > 0.0

    def test_chain_cascade(self):
        """A -> B -> C cascade gives depth 2."""
        obs = [
            {
                "observation_id": "a1",
                "platform_author_id": "user1",
                "repost_of_id": None,
                "platform_post_id": "postA",
                "observed_at": _ts(0),
            },
            {
                "observation_id": "a2",
                "platform_author_id": "user2",
                "repost_of_id": "postA",
                "platform_post_id": "postB",
                "observed_at": _ts(5),
            },
            {
                "observation_id": "a3",
                "platform_author_id": "user3",
                "repost_of_id": "postB",
                "platform_post_id": "postC",
                "observed_at": _ts(10),
            },
        ]
        origins = []  # All posts are in our observation set
        result = compute_cascade_metrics(obs, origins)
        assert result["cascade_depth_avg"] == 2.0
        assert result["cascade_speed_avg"] > 0.0

    def test_wide_cascade(self):
        """One original with 3 reposts -> depth 1, all at same level."""
        obs = [
            {
                "observation_id": "a1",
                "platform_author_id": "user1",
                "repost_of_id": None,
                "platform_post_id": "orig",
                "observed_at": _ts(0),
            },
            {
                "observation_id": "a2",
                "platform_author_id": "user2",
                "repost_of_id": "orig",
                "platform_post_id": "r1",
                "observed_at": _ts(2),
            },
            {
                "observation_id": "a3",
                "platform_author_id": "user3",
                "repost_of_id": "orig",
                "platform_post_id": "r2",
                "observed_at": _ts(4),
            },
            {
                "observation_id": "a4",
                "platform_author_id": "user4",
                "repost_of_id": "orig",
                "platform_post_id": "r3",
                "observed_at": _ts(6),
            },
        ]
        result = compute_cascade_metrics(obs, [])
        assert result["cascade_depth_avg"] == 1.0

    def test_empty_observations(self):
        result = compute_cascade_metrics([], [])
        assert result == {"cascade_depth_avg": 0.0, "cascade_speed_avg": 0.0}

    def test_external_origin_speeds(self):
        """When origin is only in the origins list (not in observations),
        speed should still be computed from origin timestamp."""
        obs = [
            {
                "observation_id": "a1",
                "platform_author_id": "user1",
                "repost_of_id": "ext_post",
                "platform_post_id": "repost1",
                "observed_at": _ts(10),
            },
        ]
        origins = [
            {
                "platform_post_id": "ext_post",
                "platform_author_id": "ext_author",
                "observed_at": _ts(0),
            },
        ]
        result = compute_cascade_metrics(obs, origins)
        assert result["cascade_depth_avg"] == 1.0
        # 10 minutes = 600 seconds
        assert result["cascade_speed_avg"] == 600.0
