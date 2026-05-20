# SPDX-License-Identifier: AGPL-3.0-only
"""Information-theoretic features for behavioral fingerprinting.

Implements Shannon entropy, KL divergence, and mutual information for
detecting coordinated inauthentic behavior.  Low posting-time entropy
signals bot-like regularity; high KL divergence between time windows
flags account hijacking or campaign pivots; elevated mutual information
between two accounts reveals coordinated timing even without exact
timestamp overlap.

Based on research doc 019 — evenwicht Chapter 28.
"""
from __future__ import annotations

import math
from collections import Counter


def shannon_entropy(distribution: list[float]) -> float:
    """Shannon entropy H(X) = -Sum p(x) log2 p(x).

    Parameters
    ----------
    distribution:
        List of probabilities (or counts — they are normalised internally).

    Returns
    -------
    Entropy in bits.  0 = deterministic, log2(n) = uniform.
    """
    total = sum(distribution)
    if total == 0:
        return 0.0
    h = 0.0
    for p in distribution:
        p_norm = p / total
        if p_norm > 0:
            h -= p_norm * math.log2(p_norm)
    return round(h, 6)


def posting_time_entropy(hours: list[int]) -> float:
    """Entropy of an account's posting-hour distribution.

    Parameters
    ----------
    hours:
        List of posting hours (0-23) from observations.

    Returns
    -------
    Entropy in bits.
    Low = bot (regular schedule), High = human (irregular).
    Max = log2(24) ~ 4.58 bits (uniform across all hours).
    """
    if not hours:
        return 0.0
    counts = Counter(hours)
    total = sum(counts.values())
    distribution = [counts.get(h, 0) / total for h in range(24)]
    return shannon_entropy(distribution)


def hashtag_entropy(hashtags: list[str]) -> float:
    """Entropy of an account's hashtag usage distribution.

    Low entropy = narrow campaign focus (bot signal).
    High entropy = diverse topics (organic signal).
    """
    if not hashtags:
        return 0.0
    counts = Counter(hashtags)
    total = sum(counts.values())
    distribution = [c / total for c in counts.values()]
    return shannon_entropy(distribution)


def kl_divergence(
    p: list[float], q: list[float], epsilon: float = 1e-10
) -> float:
    """KL divergence D_KL(P || Q) = Sum P(x) * log(P(x) / Q(x)).

    Measures how much distribution P diverges from baseline Q.
    Uses epsilon smoothing to avoid log(0).

    Parameters
    ----------
    p:
        Observed distribution (or counts).
    q:
        Baseline distribution (or counts).
    epsilon:
        Smoothing constant added to both distributions.

    Returns
    -------
    Divergence in bits.  0 = identical, higher = more divergent.
    """
    if len(p) != len(q):
        raise ValueError("Distributions must have same length")
    total_p = sum(p) or 1.0
    total_q = sum(q) or 1.0
    d = 0.0
    for pi, qi in zip(p, q):
        pi_norm = (pi / total_p) + epsilon
        qi_norm = (qi / total_q) + epsilon
        d += pi_norm * math.log2(pi_norm / qi_norm)
    return round(max(0.0, d), 6)


def behavioral_drift(
    baseline_hours: list[int],
    current_hours: list[int],
) -> float:
    """KL divergence between baseline and current posting-hour distributions.

    A high value indicates the account's behavior changed significantly,
    which may signal a hijacked account or a shift to a new campaign.

    Parameters
    ----------
    baseline_hours:
        Posting hours from the reference period.
    current_hours:
        Posting hours from the observation period.

    Returns
    -------
    KL divergence in bits.
    """
    if not baseline_hours or not current_hours:
        return 0.0
    baseline_counts = Counter(baseline_hours)
    current_counts = Counter(current_hours)
    p = [current_counts.get(h, 0) for h in range(24)]
    q = [baseline_counts.get(h, 0) for h in range(24)]
    total_p = sum(p) or 1.0
    total_q = sum(q) or 1.0
    return kl_divergence(
        [x / total_p for x in p],
        [x / total_q for x in q],
    )


def mutual_information(
    hours_a: list[int],
    hours_b: list[int],
    bins: int = 24,
) -> float:
    """Mutual information I(X;Y) = H(X) + H(Y) - H(X,Y).

    Measures timing dependence between two accounts.  High MI reveals
    coordinated posting even without exact timestamp matches.

    Parameters
    ----------
    hours_a:
        Posting hours for account A.
    hours_b:
        Posting hours for account B.
    bins:
        Number of hour bins (default 24).

    Returns
    -------
    MI in bits.  0 = independent, higher = more coordinated.
    """
    if not hours_a or not hours_b:
        return 0.0

    min_len = min(len(hours_a), len(hours_b))
    a = hours_a[:min_len]
    b = hours_b[:min_len]

    # Marginal entropies
    h_a = posting_time_entropy(a)
    h_b = posting_time_entropy(b)

    # Joint entropy
    joint = [(ha, hb) for ha, hb in zip(a, b)]
    joint_counts = Counter(joint)
    total = len(joint)
    joint_dist = [c / total for c in joint_counts.values()]
    h_ab = shannon_entropy(joint_dist)

    mi = h_a + h_b - h_ab
    return round(max(0.0, mi), 6)
