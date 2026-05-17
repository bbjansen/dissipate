import pytest
from campaign_detection.layer1.burst import detect_burst


def test_burst_detected_when_rate_exceeds_3_sigma():
    # baseline: mean=5, std=2 → threshold = 5 + 3*2 = 11; need current_count > 11
    baseline_samples = [5] * 20 + [3, 7, 4, 6]  # mean=5, std=1.0
    # Use a wider-spread baseline so std=2: [1,2,3,4,5,6,7,8,9] * ~3 samples each
    baseline_samples = [5 + (i % 5) - 2 for i in range(24)]  # values 3-7, mean≈5, std≈1.4
    # For clarity use an explicit baseline with mean=5, std=2:
    baseline_samples = [3, 7, 3, 7] * 6  # mean=5, std=2; threshold = 5 + 3*2 = 11
    current_count = 12  # 12 > 11 → burst (>3σ)
    flag = detect_burst(current_count=current_count, baseline_samples=baseline_samples)
    assert flag is not None
    assert flag["type"] == "burst"
    assert flag["confidence"] > 0.0


def test_no_burst_within_3_sigma():
    # Same baseline: mean=5, std=2 → threshold = 11; current_count=9 < 11 → no burst
    baseline_samples = [3, 7, 3, 7] * 6  # mean=5, std=2
    current_count = 9  # 9 < 5 + 3*2 = 11 → no burst
    flag = detect_burst(current_count=current_count, baseline_samples=baseline_samples)
    assert flag is None


def test_burst_with_zero_std_uses_absolute_threshold():
    # Flat baseline — std = 0; any rate > mean triggers
    baseline_samples = [5] * 24
    flag = detect_burst(current_count=6, baseline_samples=baseline_samples)
    assert flag is not None
