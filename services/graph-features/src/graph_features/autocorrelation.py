"""Autocorrelation analysis for bot-regularity detection.

AR(1) structure with |phi| > 0.7 indicates scheduled posting (bot signal).
Human accounts have decaying or low ACF.

Reference: evenwicht Chapter 21 (Time Series)
"""
from __future__ import annotations

import numpy as np


def compute_acf(values: list[float], max_lag: int = 12) -> list[float]:
    """Compute autocorrelation function up to max_lag.

    Returns: list of ACF values [rho(0)=1.0, rho(1), rho(2), ...]
    """
    x = np.array(values, dtype=float)
    n = len(x)
    if n < max_lag + 2:
        return [1.0]

    x_centered = x - x.mean()
    gamma_0 = np.dot(x_centered, x_centered) / n

    if gamma_0 == 0:
        return [1.0] + [0.0] * max_lag

    acf = [1.0]
    for h in range(1, max_lag + 1):
        gamma_h = np.dot(x_centered[:n - h], x_centered[h:]) / n
        acf.append(round(float(gamma_h / gamma_0), 6))

    return acf


def compute_pacf(values: list[float], max_lag: int = 12) -> list[float]:
    """Compute partial autocorrelation function via Durbin-Levinson recursion.

    Returns: list of PACF values [phi(0)=1.0, phi(1,1), phi(2,2), ...]
    """
    acf = compute_acf(values, max_lag)
    if len(acf) <= 1:
        return [1.0]

    pacf = [1.0]
    phi = {}

    for k in range(1, min(max_lag + 1, len(acf))):
        if k == 1:
            phi[(1, 1)] = acf[1]
            pacf.append(round(acf[1], 6))
        else:
            num = acf[k] - sum(phi[(k - 1, j)] * acf[k - j] for j in range(1, k))
            den = 1.0 - sum(phi[(k - 1, j)] * acf[j] for j in range(1, k))
            if abs(den) < 1e-10:
                pacf.append(0.0)
                break
            phi[(k, k)] = num / den
            for j in range(1, k):
                phi[(k, j)] = phi[(k - 1, j)] - phi[(k, k)] * phi[(k - 1, k - j)]
            pacf.append(round(float(phi[(k, k)]), 6))

    return pacf


def bot_regularity_score(posting_intervals: list[float]) -> dict:
    """Compute bot-regularity score from posting intervals.

    Args:
        posting_intervals: time gaps between consecutive posts (seconds)

    Returns:
        dict with acf_lag1, pacf_lag1, is_regular (AR(1) with |phi| > 0.7)
    """
    if len(posting_intervals) < 15:
        return {"acf_lag1": 0.0, "pacf_lag1": 0.0, "is_regular": False, "ar1_phi": 0.0}

    acf = compute_acf(posting_intervals, max_lag=3)
    pacf = compute_pacf(posting_intervals, max_lag=3)

    acf_lag1 = acf[1] if len(acf) > 1 else 0.0
    pacf_lag1 = pacf[1] if len(pacf) > 1 else 0.0

    return {
        "acf_lag1": acf_lag1,
        "pacf_lag1": pacf_lag1,
        "ar1_phi": pacf_lag1,
        "is_regular": abs(pacf_lag1) > 0.7,
    }
