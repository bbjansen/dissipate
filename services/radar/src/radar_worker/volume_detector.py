# SPDX-License-Identifier: AGPL-3.0-only
"""Volume spike detection for Radar watchlist items.

Compares the current observation count in a time window against a rolling
baseline (24h of 5-min buckets). A spike is detected when the current count
exceeds mean + sigma_threshold * std of the baseline.

Mirrors the burst detection logic from campaign detection Layer 1.
"""
from __future__ import annotations

import math
from typing import Any


def detect_volume_spike(
    current_count: int,
    baseline_samples: list[float],
    sigma_threshold: float = 3.0,
) -> dict[str, Any] | None:
    """Detect a volume spike.

    Returns a detection dict if current_count exceeds mean + sigma_threshold * std
    of baseline_samples. Returns None if no spike detected.
    """
    if not baseline_samples:
        return None

    n = len(baseline_samples)
    mean = sum(baseline_samples) / n
    variance = sum((x - mean) ** 2 for x in baseline_samples) / n
    std = math.sqrt(variance)

    threshold = mean + sigma_threshold * std
    if current_count > threshold:
        z_score = (current_count - mean) / std if std > 0 else 99.0
        confidence = min(1.0, (z_score - sigma_threshold) / sigma_threshold)
        return {
            "type": "volume_spike",
            "confidence": confidence,
            "z_score": z_score,
            "threshold": threshold,
            "baseline_mean": mean,
            "current_count": current_count,
            "sigma_threshold": sigma_threshold,
        }
    return None
