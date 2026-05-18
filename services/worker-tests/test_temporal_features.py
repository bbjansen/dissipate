# SPDX-License-Identifier: AGPL-3.0-only
"""Unit tests for TemporalFeatureWorker analysis logic.

Uses synthetic timestamps — no database or RabbitMQ required.
"""
from __future__ import annotations

import math
from datetime import datetime, timedelta, timezone

import pytest

from temporal_features.analysis import (
    compute_avg_interval,
    compute_interval_entropy,
    compute_interval_zscore,
    compute_intervals,
    compute_posting_regularity,
    detect_bursts,
)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _ts(offset_seconds: int = 0) -> datetime:
    """Return a UTC timestamp offset from a fixed base."""
    base = datetime(2026, 5, 18, 12, 0, 0, tzinfo=timezone.utc)
    return base + timedelta(seconds=offset_seconds)


def _regular_timestamps(count: int, interval_s: int = 300) -> list[datetime]:
    """Generate perfectly regular posting timestamps."""
    return [_ts(i * interval_s) for i in range(count)]


def _burst_timestamps(
    count: int,
    burst_start: int = 0,
    burst_interval_s: int = 5,
    regular_count: int = 20,
    regular_interval_s: int = 600,
) -> list[datetime]:
    """Generate timestamps with a burst window followed by regular posting."""
    burst = [_ts(burst_start + i * burst_interval_s) for i in range(count)]
    regular_start = burst_start + count * burst_interval_s + 3600
    regular = [_ts(regular_start + i * regular_interval_s) for i in range(regular_count)]
    return sorted(burst + regular)


# ---------------------------------------------------------------------------
# compute_intervals tests
# ---------------------------------------------------------------------------

class TestComputeIntervals:

    def test_empty_list(self) -> None:
        assert compute_intervals([]) == []

    def test_single_timestamp(self) -> None:
        assert compute_intervals([_ts()]) == []

    def test_two_timestamps(self) -> None:
        intervals = compute_intervals([_ts(0), _ts(60)])
        assert intervals == [60.0]

    def test_regular_spacing(self) -> None:
        ts = _regular_timestamps(5, interval_s=300)
        intervals = compute_intervals(ts)
        assert len(intervals) == 4
        assert all(i == 300.0 for i in intervals)

    def test_irregular_spacing(self) -> None:
        ts = [_ts(0), _ts(10), _ts(100), _ts(1000)]
        intervals = compute_intervals(ts)
        assert intervals == [10.0, 90.0, 900.0]


# ---------------------------------------------------------------------------
# compute_interval_entropy tests
# ---------------------------------------------------------------------------

class TestComputeIntervalEntropy:

    def test_empty_input(self) -> None:
        assert compute_interval_entropy([]) == 0.0

    def test_uniform_intervals(self) -> None:
        """All intervals the same value should yield low entropy."""
        intervals = [300.0] * 50
        ent = compute_interval_entropy(intervals)
        assert ent >= 0.0
        # All values in one bin -> entropy should be 0 (or very close)
        assert ent < 0.01

    def test_varied_intervals(self) -> None:
        """Spread-out intervals should yield higher entropy than uniform."""
        import random
        random.seed(42)
        uniform = [300.0] * 50
        varied = [random.uniform(1, 10000) for _ in range(50)]
        ent_uniform = compute_interval_entropy(uniform)
        ent_varied = compute_interval_entropy(varied)
        assert ent_varied > ent_uniform

    def test_two_values(self) -> None:
        intervals = [10.0, 10000.0]
        ent = compute_interval_entropy(intervals, num_bins=10)
        assert ent >= 0.0


# ---------------------------------------------------------------------------
# compute_interval_zscore tests
# ---------------------------------------------------------------------------

class TestComputeIntervalZscore:

    def test_insufficient_data(self) -> None:
        assert compute_interval_zscore(100.0, [50.0, 150.0]) == 0.0

    def test_typical_interval(self) -> None:
        """An interval close to the median should have a small z-score."""
        intervals = [300.0 + i * 10 for i in range(20)]
        median_approx = 395.0
        z = compute_interval_zscore(median_approx, intervals)
        assert abs(z) < 1.0

    def test_outlier_interval(self) -> None:
        """An extremely large interval should have a large z-score."""
        intervals = [300.0 + i * 10 for i in range(20)]
        z = compute_interval_zscore(100000.0, intervals)
        assert abs(z) > 5.0

    def test_zero_iqr(self) -> None:
        """All identical intervals -> IQR=0 -> z-score=0."""
        intervals = [300.0] * 10
        z = compute_interval_zscore(300.0, intervals)
        assert z == 0.0


# ---------------------------------------------------------------------------
# detect_bursts tests
# ---------------------------------------------------------------------------

class TestDetectBursts:

    def test_no_burst_in_regular_posting(self) -> None:
        ts = _regular_timestamps(20, interval_s=600)
        score = detect_bursts(ts, burst_count=5, burst_window_s=60)
        assert score == 0.0

    def test_burst_detected(self) -> None:
        """5 posts in 25 seconds (5s apart) should be detected as a burst."""
        ts = _burst_timestamps(
            count=6, burst_start=0, burst_interval_s=5,
            regular_count=20, regular_interval_s=600,
        )
        score = detect_bursts(ts, burst_count=5, burst_window_s=60)
        assert score > 0.0

    def test_insufficient_timestamps(self) -> None:
        ts = [_ts(0), _ts(1), _ts(2)]
        score = detect_bursts(ts, burst_count=5, burst_window_s=60)
        assert score == 0.0

    def test_exact_threshold(self) -> None:
        """Exactly burst_count posts within window should trigger."""
        ts = [_ts(i * 10) for i in range(5)]
        ts.extend([_ts(1000 + i * 600) for i in range(20)])
        ts.sort()
        score = detect_bursts(ts, burst_count=5, burst_window_s=60)
        assert score > 0.0

    def test_just_below_threshold(self) -> None:
        """4 posts when threshold is 5 should not trigger."""
        ts = [_ts(i * 10) for i in range(4)]
        ts.extend([_ts(1000 + i * 600) for i in range(20)])
        ts.sort()
        score = detect_bursts(ts, burst_count=5, burst_window_s=60)
        assert score == 0.0


# ---------------------------------------------------------------------------
# compute_posting_regularity tests
# ---------------------------------------------------------------------------

class TestComputePostingRegularity:

    def test_empty_input(self) -> None:
        assert compute_posting_regularity([]) == 0.0

    def test_perfectly_regular(self) -> None:
        intervals = [300.0] * 50
        reg = compute_posting_regularity(intervals)
        assert reg == 1.0

    def test_highly_irregular(self) -> None:
        """Mix of very short and very long intervals yields lower regularity."""
        intervals = [1.0, 500000.0, 2.0, 400000.0, 1.0, 600000.0, 3.0, 300000.0]
        reg = compute_posting_regularity(intervals)
        assert reg < 0.5

    def test_moderate_variation(self) -> None:
        intervals = [300.0, 310.0, 290.0, 305.0, 295.0]
        reg = compute_posting_regularity(intervals)
        assert 0.9 < reg <= 1.0


# ---------------------------------------------------------------------------
# compute_avg_interval tests
# ---------------------------------------------------------------------------

class TestComputeAvgInterval:

    def test_empty(self) -> None:
        assert compute_avg_interval([]) == 0

    def test_single_value(self) -> None:
        assert compute_avg_interval([600.0]) == 600

    def test_multiple_values(self) -> None:
        assert compute_avg_interval([100.0, 200.0, 300.0]) == 200

    def test_rounds_to_integer(self) -> None:
        result = compute_avg_interval([100.0, 101.0])
        assert isinstance(result, int)
        assert result in (100, 101)  # banker's rounding: 100.5 -> 100
