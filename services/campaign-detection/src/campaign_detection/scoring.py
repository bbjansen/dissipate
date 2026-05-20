from __future__ import annotations

from datetime import datetime, timedelta
from collections import defaultdict
from typing import Any

WEIGHTS: dict[str, float] = {
    "structural": 0.30,
    "temporal":   0.25,
    "content":    0.25,
    "behavioral": 0.20,
}

DETECTED_THRESHOLD = 0.5

# R0 confidence adjustment bounds
R0_BOOST_MAX = 0.15    # Max boost for strongly growing cascades
R0_PENALTY_MAX = -0.10  # Max penalty for dying cascades


def estimate_r0(
    cascade_events: list[dict],
    window_hours: float = 24.0,
) -> float:
    """Estimate basic reproduction number R0 from a cascade.

    Parameters
    ----------
    cascade_events:
        List of dicts with 'timestamp' (ISO string or datetime) and
        'author_id' (the account that spread the narrative).
    window_hours:
        Time window in hours used to define "active spreaders".

    Returns
    -------
    Estimated R0.  R0 > 1 = growing, R0 < 1 = self-limiting, 0.0 if insufficient data.
    """
    if len(cascade_events) < 3:
        return 0.0

    events = []
    for e in cascade_events:
        ts = e.get("timestamp")
        if isinstance(ts, str):
            ts = datetime.fromisoformat(ts.replace("Z", "+00:00"))
        events.append({"ts": ts, "author": e.get("author_id", "")})

    events.sort(key=lambda x: x["ts"])

    window = timedelta(hours=window_hours)
    seen_authors: set[str] = set()
    r0_estimates: list[float] = []

    for i, event in enumerate(events):
        t = event["ts"]
        active: set[str] = set()
        for prev in events[:i]:
            if t - prev["ts"] <= window:
                active.add(prev["author"])

        if event["author"] not in seen_authors:
            seen_authors.add(event["author"])
            if active:
                r0_estimates.append(1.0 / len(active))

    if not r0_estimates:
        return 0.0

    first_half_authors = set(
        e["author"] for e in events[: len(events) // 2]
    )
    r0 = len(r0_estimates) / max(1, len(first_half_authors))
    return round(r0, 4)


def r0_to_delta(r0: float) -> float:
    """Convert an R0 value to a confidence delta.

    R0 > 1 (growing cascade) -> positive boost (up to +0.15)
    R0 < 1 (dying cascade) -> negative penalty (down to -0.10)
    R0 == 1 or 0 -> no adjustment
    """
    if r0 <= 0.0:
        return 0.0
    if r0 > 1.0:
        # Scale boost: R0 1.5 -> ~0.075, R0 2.0 -> ~0.10, R0 3.0+ -> 0.15
        boost = min((r0 - 1.0) * 0.075, R0_BOOST_MAX)
        return round(boost, 4)
    elif r0 < 1.0:
        # Scale penalty: R0 0.5 -> -0.05, R0 0.0 -> -0.10
        penalty = max((r0 - 1.0) * 0.10, R0_PENALTY_MAX)
        return round(penalty, 4)
    return 0.0


def compute_confidence(
    structural: float,
    temporal: float,
    content: float,
    behavioral: float,
    ccm_delta: float = 0.0,
    cascade_r0: float = 0.0,
) -> dict[str, Any]:
    """Compute weighted confidence score per spec section 5.

    Order of operations (spec-mandated):
      1. Compute 4-dimensional weighted sum.
      2. Add CCM delta (may be +0.15, -0.10, or 0.0).
      3. Apply R0 cascade adjustment (boost for growing, penalty for dying).
      4. Clamp result to [0.0, 1.0].

    Returns the score and whether it crosses the detected threshold (>= 0.5).
    """
    weighted_sum = (
        WEIGHTS["structural"]  * structural
        + WEIGHTS["temporal"]  * temporal
        + WEIGHTS["content"]   * content
        + WEIGHTS["behavioral"] * behavioral
    )
    # CCM delta applied BEFORE clamp
    r0_delta = r0_to_delta(cascade_r0)
    raw = weighted_sum + ccm_delta + r0_delta
    score = max(0.0, min(1.0, raw))

    return {
        "confidence_score": score,
        "confidence_structural": structural,
        "confidence_temporal": temporal,
        "confidence_content": content,
        "confidence_behavioral": behavioral,
        "ccm_delta": ccm_delta,
        "cascade_r0": cascade_r0,
        "r0_delta": r0_delta,
        "triggers_detected": score >= DETECTED_THRESHOLD,
    }
