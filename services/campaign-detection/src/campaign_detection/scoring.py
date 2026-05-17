from __future__ import annotations
from typing import Any

WEIGHTS: dict[str, float] = {
    "structural": 0.30,
    "temporal":   0.25,
    "content":    0.25,
    "behavioral": 0.20,
}

DETECTED_THRESHOLD = 0.5


def compute_confidence(
    structural: float,
    temporal: float,
    content: float,
    behavioral: float,
    ccm_delta: float = 0.0,
) -> dict[str, Any]:
    """Compute weighted confidence score per spec section 5.

    Order of operations (spec-mandated):
      1. Compute 4-dimensional weighted sum.
      2. Add CCM delta (may be +0.15, -0.10, or 0.0).
      3. Clamp result to [0.0, 1.0].

    Returns the score and whether it crosses the detected threshold (>= 0.5).
    """
    weighted_sum = (
        WEIGHTS["structural"]  * structural
        + WEIGHTS["temporal"]  * temporal
        + WEIGHTS["content"]   * content
        + WEIGHTS["behavioral"] * behavioral
    )
    # CCM delta applied BEFORE clamp
    raw = weighted_sum + ccm_delta
    score = max(0.0, min(1.0, raw))

    return {
        "confidence_score": score,
        "confidence_structural": structural,
        "confidence_temporal": temporal,
        "confidence_content": content,
        "confidence_behavioral": behavioral,
        "ccm_delta": ccm_delta,
        "triggers_detected": score >= DETECTED_THRESHOLD,
    }
