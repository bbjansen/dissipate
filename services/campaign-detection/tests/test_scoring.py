import pytest
from campaign_detection.scoring import compute_confidence, WEIGHTS


def test_weights_sum_to_one():
    assert abs(sum(WEIGHTS.values()) - 1.0) < 1e-9


def test_score_below_threshold_stays_candidate():
    result = compute_confidence(
        structural=0.3, temporal=0.2, content=0.1, behavioral=0.1,
        ccm_delta=0.0,
    )
    assert result["confidence_score"] < 0.5
    assert result["triggers_detected"] is False


def test_score_above_threshold_triggers_detected():
    result = compute_confidence(
        structural=0.8, temporal=0.7, content=0.6, behavioral=0.5,
        ccm_delta=0.0,
    )
    assert result["confidence_score"] >= 0.5
    assert result["triggers_detected"] is True


def test_ccm_boost_applied_before_clamp():
    # Near-max scores + CCM boost should clamp at 1.0, not exceed
    result = compute_confidence(
        structural=1.0, temporal=1.0, content=1.0, behavioral=1.0,
        ccm_delta=0.15,
    )
    assert result["confidence_score"] == pytest.approx(1.0)


def test_ccm_penalty_can_suppress_detection():
    # Scores that would just cross threshold without CCM penalty
    # 0.30*0.6 + 0.25*0.5 + 0.25*0.5 + 0.20*0.5 = 0.18+0.125+0.125+0.10 = 0.53
    # - 0.10 (CCM penalty) = 0.43 → below 0.5
    result = compute_confidence(
        structural=0.6, temporal=0.5, content=0.5, behavioral=0.5,
        ccm_delta=-0.10,
    )
    assert result["confidence_score"] < 0.5
    assert result["triggers_detected"] is False


def test_exact_weight_formula():
    s, t, c, b = 0.5, 0.4, 0.3, 0.2
    expected = 0.30 * s + 0.25 * t + 0.25 * c + 0.20 * b
    result = compute_confidence(structural=s, temporal=t, content=c, behavioral=b, ccm_delta=0.0)
    assert result["confidence_score"] == pytest.approx(expected, abs=1e-6)
