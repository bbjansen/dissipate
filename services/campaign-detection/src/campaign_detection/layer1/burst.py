from __future__ import annotations
import math
from typing import Any

# Spec Layer 1 detection table: "Burst detection" requires >3σ above rolling 24h baseline.
SIGMA_THRESHOLD = 3.0


def detect_burst(
    current_count: int,
    baseline_samples: list[float],
    sigma_threshold: float = SIGMA_THRESHOLD,
    window_minutes: int = 5,
) -> dict[str, Any] | None:
    """Detect a posting-rate burst.

    Returns a flag dict if current_count exceeds mean + sigma_threshold * std
    of baseline_samples (rolling 24 h 5-min bucket counts).
    Threshold is >3σ per spec Layer 1 detection table.
    """
    if not baseline_samples:
        return None

    n = len(baseline_samples)
    mean = sum(baseline_samples) / n
    variance = sum((x - mean) ** 2 for x in baseline_samples) / n
    std = math.sqrt(variance)

    threshold = mean + sigma_threshold * std
    if current_count > threshold:
        z_score = (current_count - mean) / std if std > 0 else 99.0  # 99.0 sentinel: float("inf") is not valid RFC 7159 JSON
        confidence = min(1.0, (z_score - sigma_threshold) / sigma_threshold)
        return {
            "type": "burst",
            "confidence": confidence,
            "z_score": z_score,
            "threshold": threshold,
            "current_count": current_count,
            "window_minutes": window_minutes,
            "peer_ids": [],
        }
    return None
