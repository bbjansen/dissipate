# SPDX-License-Identifier: AGPL-3.0-only
"""Tests for Radar volume spike detection."""
from __future__ import annotations

import pytest


def test_detect_spike_above_threshold():
    from radar_worker.volume_detector import detect_volume_spike

    # Baseline: mean=100, std=10. Current=140 => z=4.0, threshold=130 (3 sigma)
    baseline = [90.0, 100.0, 110.0, 95.0, 105.0, 100.0, 100.0, 100.0, 100.0, 100.0]
    result = detect_volume_spike(current_count=140, baseline_samples=baseline, sigma_threshold=3.0)
    assert result is not None
    assert result["type"] == "volume_spike"
    assert result["current_count"] == 140
    assert result["z_score"] > 3.0


def test_detect_spike_below_threshold_returns_none():
    from radar_worker.volume_detector import detect_volume_spike

    # Baseline: mean=100, std=10. Current=110 => z=1.0, threshold=130 (3 sigma)
    baseline = [90.0, 100.0, 110.0, 95.0, 105.0, 100.0, 100.0, 100.0, 100.0, 100.0]
    result = detect_volume_spike(current_count=110, baseline_samples=baseline, sigma_threshold=3.0)
    assert result is None


def test_detect_spike_empty_baseline_returns_none():
    from radar_worker.volume_detector import detect_volume_spike

    result = detect_volume_spike(current_count=100, baseline_samples=[], sigma_threshold=3.0)
    assert result is None


def test_detect_spike_zero_std_uses_sentinel():
    from radar_worker.volume_detector import detect_volume_spike

    # All baseline values identical => std=0. Any value above mean should spike.
    baseline = [50.0, 50.0, 50.0, 50.0, 50.0]
    result = detect_volume_spike(current_count=51, baseline_samples=baseline, sigma_threshold=3.0)
    assert result is not None
    assert result["z_score"] == 99.0  # Sentinel for zero-std


def test_detect_spike_confidence_clamped_to_1():
    from radar_worker.volume_detector import detect_volume_spike

    # Extreme spike should clamp confidence at 1.0
    baseline = [10.0, 10.0, 10.0, 10.0, 10.0]
    result = detect_volume_spike(current_count=1000, baseline_samples=baseline, sigma_threshold=3.0)
    assert result is not None
    assert result["confidence"] <= 1.0


def test_detect_spike_custom_sigma_threshold():
    from radar_worker.volume_detector import detect_volume_spike

    # With sigma_threshold=2.0, a z-score of 2.5 should trigger
    baseline = [100.0, 100.0, 100.0, 100.0, 100.0, 90.0, 110.0, 100.0]
    result = detect_volume_spike(current_count=115, baseline_samples=baseline, sigma_threshold=2.0)
    # Mean ~100, std ~5.6, threshold ~111.2, current 115 > threshold
    assert result is not None


def test_detect_spike_returns_threshold_and_mean():
    from radar_worker.volume_detector import detect_volume_spike

    baseline = [100.0] * 20
    baseline[0] = 80.0
    baseline[1] = 120.0
    result = detect_volume_spike(current_count=200, baseline_samples=baseline, sigma_threshold=3.0)
    assert result is not None
    assert "threshold" in result
    assert "baseline_mean" in result
    assert result["baseline_mean"] > 0
