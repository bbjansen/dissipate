from __future__ import annotations

import logging
from datetime import datetime, timedelta
from collections import defaultdict
from typing import Any, TYPE_CHECKING

import structlog

if TYPE_CHECKING:
    import asyncpg

log = structlog.get_logger()

WEIGHTS: dict[str, float] = {
    "structural": 0.30,
    "temporal":   0.25,
    "content":    0.25,
    "behavioral": 0.20,
}

DETECTED_THRESHOLD = 0.5

# Per-dimension solo thresholds: strong evidence in a single dimension
# is sufficient to trigger detection, even without data from other dimensions.
# This prevents structural-only (Layer 2) or temporal-only (Layer 1) signals
# from being mathematically unable to cross the weighted DETECTED_THRESHOLD.
STRUCTURAL_SOLO_THRESHOLD = 0.75
TEMPORAL_SOLO_THRESHOLD = 0.80
CONTENT_SOLO_THRESHOLD = 0.85

# R0 confidence adjustment bounds
R0_BOOST_MAX = 0.15    # Max boost for strongly growing cascades
R0_PENALTY_MAX = -0.10  # Max penalty for dying cascades

# When the significance gate closes (no Layer 1 flag survives multiple-testing
# correction), cap the score just below the detection threshold so a campaign
# built purely on chance-level flags cannot be promoted.
_GATE_EPSILON = 1e-6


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


def bonferroni_corrected_flags(
    flag_pvalues: list[float],
    alpha: float = 0.05,
) -> dict:
    """Apply Bonferroni correction to multiple Layer 1 flags.

    Each flag has an associated p-value (probability of observing by chance).
    Reject H0 (flag is real) only if p < alpha/m where m is number of tests.

    Returns: {corrected_alpha, significant_flags, total_flags, raw_significant}
    """
    m = len(flag_pvalues)
    if m == 0:
        return {"corrected_alpha": alpha, "significant_flags": 0, "total_flags": 0}

    corrected_alpha = alpha / m
    significant = sum(1 for p in flag_pvalues if p < corrected_alpha)

    return {
        "corrected_alpha": round(corrected_alpha, 6),
        "significant_flags": significant,
        "total_flags": m,
        "raw_significant": sum(1 for p in flag_pvalues if p < alpha),
    }


def holm_bonferroni(
    flag_pvalues: list[tuple[str, float]],
    alpha: float = 0.05,
) -> list[tuple[str, bool]]:
    """Holm-Bonferroni step-down procedure (less conservative than Bonferroni).

    Args:
        flag_pvalues: list of (flag_name, p_value) tuples
        alpha: family-wise error rate target

    Returns: list of (flag_name, is_significant) tuples
    """
    m = len(flag_pvalues)
    if m == 0:
        return []

    sorted_flags = sorted(flag_pvalues, key=lambda x: x[1])
    results = []

    for i, (name, p) in enumerate(sorted_flags):
        threshold = alpha / (m - i)
        if p < threshold:
            results.append((name, True))
        else:
            # Once we fail to reject, all remaining are not significant
            results.extend((n, False) for n, _ in sorted_flags[i:])
            break

    return results


def compute_confidence(
    structural: float,
    temporal: float,
    content: float,
    behavioral: float,
    ccm_delta: float = 0.0,
    cascade_r0: float = 0.0,
    flag_pvalues: list[tuple[str, float]] | None = None,
    alpha: float = 0.05,
    window_breadth_bonus: float = 0.0,
) -> dict[str, Any]:
    """Compute weighted confidence score per spec section 5.

    Order of operations (spec-mandated):
      1. Compute 4-dimensional weighted sum.
      2. Add CCM delta (may be +0.15, -0.10, or 0.0).
      3. Apply R0 cascade adjustment (boost for growing, penalty for dying).
      4. Add window breadth bonus (signals detected across multiple time windows).
      5. Clamp result to [0.0, 1.0].

    If *flag_pvalues* is provided (list of (flag_name, p_value) tuples for
    Layer 1 flags like co-timing, co-URL, text-hash, co-reply), the
    Holm-Bonferroni procedure is applied and the result is logged alongside
    the standard scoring.  The existing scoring logic is **not** replaced;
    the correction info is returned as extra metadata so callers can compare.

    Args:
        window_breadth_bonus: Additional confidence boost when signals are
            detected across multiple analysis windows (e.g. both 1h and 7d).
            Clamped to [0.0, 0.10]. Signals detected in multiple windows
            indicate more robust coordination evidence.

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
    clamped_breadth = max(0.0, min(0.10, window_breadth_bonus))
    raw = weighted_sum + ccm_delta + r0_delta + clamped_breadth
    score = max(0.0, min(1.0, raw))

    # Holm-Bonferroni multi-flag correction, computed up-front so it can GATE
    # the score (not merely annotate it).  The Layer 1 p-values quantify how
    # likely the temporal/content evidence is to have arisen by chance; if not
    # a single flag survives family-wise correction, that evidence is
    # statistically indistinguishable from noise.
    hb_results: list[tuple[str, bool]] | None = None
    bf_results: dict | None = None
    gate_closed = False
    if flag_pvalues:
        hb_results = holm_bonferroni(flag_pvalues, alpha=alpha)
        bf_results = bonferroni_corrected_flags(
            [p for _, p in flag_pvalues], alpha=alpha,
        )
        surviving = sum(1 for _, sig in hb_results if sig)
        gate_closed = surviving == 0

    # Per-dimension detection: strong evidence in a single dimension can
    # trigger detection even when other dimensions have no data.  This
    # handles the case where Layer 2 provides only a structural score and
    # the weighted sum alone cannot reach DETECTED_THRESHOLD.
    #
    # When the significance gate is closed, the temporal/content solo paths are
    # suppressed — they are derived from the same flags that failed correction.
    # The structural path is NOT gated: Layer 2 structural evidence carries no
    # per-flag p-values and stands on its own.
    solo_trigger = (
        structural >= STRUCTURAL_SOLO_THRESHOLD
        or (not gate_closed and temporal >= TEMPORAL_SOLO_THRESHOLD)
        or (not gate_closed and content >= CONTENT_SOLO_THRESHOLD)
    )

    if solo_trigger and score < DETECTED_THRESHOLD:
        log.info(
            "solo_trigger_fired",
            structural=structural,
            temporal=temporal,
            content=content,
            behavioral=behavioral,
            weighted_sum=round(weighted_sum, 4),
            boosted_from=round(score, 4),
            boosted_to=round(DETECTED_THRESHOLD, 4),
        )
        score = DETECTED_THRESHOLD

    # Apply the gate last: even if the weighted sum or breadth bonus pushed the
    # score over the line, a campaign whose flags all failed correction must not
    # be promoted — unless the (un-tested) structural dimension independently
    # qualifies.
    if gate_closed and structural < STRUCTURAL_SOLO_THRESHOLD:
        if score >= DETECTED_THRESHOLD:
            log.info(
                "significance_gate_closed",
                total_flags=len(flag_pvalues) if flag_pvalues else 0,
                gated_from=round(score, 4),
                gated_to=round(DETECTED_THRESHOLD - _GATE_EPSILON, 6),
                corrected_alpha=(bf_results or {}).get("corrected_alpha"),
            )
        score = min(score, DETECTED_THRESHOLD - _GATE_EPSILON)

    result: dict[str, Any] = {
        "confidence_score": score,
        "confidence_structural": structural,
        "confidence_temporal": temporal,
        "confidence_content": content,
        "confidence_behavioral": behavioral,
        "ccm_delta": ccm_delta,
        "cascade_r0": cascade_r0,
        "r0_delta": r0_delta,
        "window_breadth_bonus": clamped_breadth,
        "solo_trigger": solo_trigger,
        "significance_gate_closed": gate_closed,
        "triggers_detected": score >= DETECTED_THRESHOLD,
    }

    # Attach the correction metadata (non-replacing; callers can inspect it).
    if flag_pvalues and hb_results is not None and bf_results is not None:
        result["holm_bonferroni"] = hb_results
        result["bonferroni_summary"] = bf_results

        hb_significant = sum(1 for _, sig in hb_results if sig)
        raw_significant = bf_results.get("raw_significant", 0)
        if hb_significant != raw_significant:
            log.info(
                "bonferroni_correction_difference",
                raw_significant=raw_significant,
                holm_bonferroni_significant=hb_significant,
                total_flags=len(flag_pvalues),
                corrected_alpha=bf_results["corrected_alpha"],
            )

    return result


async def compute_ccm_delta(
    pool: "asyncpg.Pool",
    member_account_ids: list[str],
    lookback_hours: int = 48,
    max_pairs: int = 5,
) -> float:
    """Compute CCM convergence score for a campaign's member accounts.

    Fetches posting-hour time series for pairs of member accounts, runs
    CCM convergence analysis on the top most-active pairs, and returns
    the average score as a delta for the confidence formula.

    Positive = causal coupling (coordination boost).
    Negative = organic correlation (penalty).
    Near zero = no detectable coupling.

    Parameters
    ----------
    pool:
        asyncpg connection pool.
    member_account_ids:
        List of platform_author_id strings for the campaign members.
    lookback_hours:
        Hours of posting history to consider.
    max_pairs:
        Maximum number of account pairs to evaluate (top by activity).

    Returns
    -------
    CCM delta value, clamped to [-0.10, 0.15].
    """
    try:
        from graph_features.ccm import ccm_convergence_score
    except ImportError:
        log.warning("ccm_import_failed", reason="graph_features.ccm not available")
        return 0.0

    if len(member_account_ids) < 2:
        return 0.0

    # Fetch hourly posting counts per member account
    async with pool.acquire() as conn:
        rows = await conn.fetch("""
            SELECT platform_author_id,
                   EXTRACT(EPOCH FROM DATE_TRUNC('hour', observed_at))::bigint AS hour_bucket,
                   COUNT(*) AS cnt
            FROM cd_observations
            WHERE platform_author_id = ANY($1::text[])
              AND observed_at > NOW() - make_interval(hours => $2)
              AND deleted_at IS NULL
            GROUP BY platform_author_id, hour_bucket
            ORDER BY platform_author_id, hour_bucket
        """, member_account_ids, lookback_hours)

    if not rows:
        return 0.0

    # Build time series per account: {author_id -> {hour_bucket -> count}}
    series_by_author: dict[str, dict[int, int]] = defaultdict(dict)
    for row in rows:
        series_by_author[row["platform_author_id"]][row["hour_bucket"]] = int(row["cnt"])

    # Only consider accounts with enough data points
    active_authors = [
        aid for aid, buckets in series_by_author.items()
        if len(buckets) >= 15
    ]
    if len(active_authors) < 2:
        return 0.0

    # Sort by activity (most posts first), take top for pairing
    active_authors.sort(key=lambda a: sum(series_by_author[a].values()), reverse=True)
    active_authors = active_authors[:max_pairs + 1]

    # Build aligned time series for each pair
    from itertools import combinations

    all_buckets = sorted(
        set(b for aid in active_authors for b in series_by_author[aid])
    )

    if len(all_buckets) < 15:
        return 0.0

    def _make_series(author_id: str) -> list[float]:
        return [float(series_by_author[author_id].get(b, 0)) for b in all_buckets]

    pairs = list(combinations(active_authors, 2))[:max_pairs]
    scores = []

    for a, b in pairs:
        try:
            score = ccm_convergence_score(_make_series(a), _make_series(b))
            scores.append(score)
        except Exception as exc:
            log.debug("ccm_pair_failed", account_a=a, account_b=b, error=str(exc))

    if not scores:
        return 0.0

    avg_score = sum(scores) / len(scores)

    # Clamp to CCM delta bounds: positive boost up to +0.15, negative penalty down to -0.10
    clamped = max(-0.10, min(0.15, avg_score))

    log.info("ccm_delta_computed",
             pairs_evaluated=len(scores),
             avg_convergence=round(avg_score, 4),
             ccm_delta=round(clamped, 4))

    return round(clamped, 4)
