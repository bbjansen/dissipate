from __future__ import annotations
import math
from typing import Any

from scipy.stats import norm

# Spec Layer 1 detection table: "Burst detection" requires >3σ above rolling 24h baseline.
SIGMA_THRESHOLD = 3.0

# Baseline window labels and their durations in hours
BASELINE_24H = "24h"
BASELINE_7D = "7d"
BASELINE_30D = "30d"


def _z_to_pvalue(z: float) -> float:
    """Convert a z-score to a one-tailed p-value via the normal survival function."""
    return float(norm.sf(z))


def detect_burst(
    current_count: int,
    baseline_samples: list[float],
    sigma_threshold: float = SIGMA_THRESHOLD,
    window_minutes: int = 5,
    baseline_label: str = BASELINE_24H,
) -> dict[str, Any] | None:
    """Detect a posting-rate burst.

    Returns a flag dict if current_count exceeds mean + sigma_threshold * std
    of baseline_samples (rolling bucket counts).
    Threshold is >3σ per spec Layer 1 detection table.

    The ``p_value`` field is the one-tailed probability of observing a z-score
    this extreme or higher under the null hypothesis (normal posting rate).

    Args:
        current_count: Current bucket count to test.
        baseline_samples: Historical bucket counts forming the baseline.
        sigma_threshold: Number of standard deviations above mean to trigger.
        window_minutes: Bucket size in minutes.
        baseline_label: Label identifying which baseline was used (e.g. "24h",
                        "7d", "30d"). A burst detected against 30d but not 24h
                        indicates a longer-term shift in posting behavior.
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
        p_value = _z_to_pvalue(z_score)
        return {
            "type": "burst",
            "confidence": confidence,
            "z_score": z_score,
            "p_value": p_value,
            "threshold": threshold,
            "current_count": current_count,
            "window_minutes": window_minutes,
            "baseline_label": baseline_label,
            "peer_ids": [],
        }
    return None


def detect_burst_multi_baseline(
    current_count: int,
    baselines: dict[str, list[float]],
    sigma_threshold: float = SIGMA_THRESHOLD,
    window_minutes: int = 5,
) -> list[dict[str, Any]]:
    """Run burst detection against multiple baseline windows.

    Each baseline (e.g. 24h, 7d, 30d) is tested independently. A burst detected
    against a longer baseline but not a shorter one indicates a longer-term shift
    in posting behavior rather than a momentary spike.

    Args:
        current_count: Current bucket count to test.
        baselines: Mapping of baseline label to historical bucket counts,
                   e.g. ``{"24h": [...], "7d": [...], "30d": [...]}``.
        sigma_threshold: Number of standard deviations above mean to trigger.
        window_minutes: Bucket size in minutes.

    Returns:
        List of burst flag dicts, one per baseline that triggered.
    """
    flags: list[dict[str, Any]] = []
    for label, samples in baselines.items():
        flag = detect_burst(
            current_count, samples,
            sigma_threshold=sigma_threshold,
            window_minutes=window_minutes,
            baseline_label=label,
        )
        if flag is not None:
            flags.append(flag)
    return flags
