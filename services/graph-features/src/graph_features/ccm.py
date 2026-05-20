"""Convergent Cross Mapping — causal coordination vs organic virality.

When two accounts' posting patterns are causally coupled (shared controller),
CCM skill increases with library size. Organic correlation does not.

Reference: Sugihara et al. "Detecting Causality in Complex Ecosystems" Science 2012
"""
from __future__ import annotations

import numpy as np
from collections import defaultdict


def ccm(x: list[float], y: list[float], tau: int = 1, E: int = 3, lib_sizes: list[int] | None = None) -> list[dict]:
    """Convergent Cross Mapping between time series x and y.

    Args:
        x, y: Equal-length time series (e.g., posting counts per hour)
        tau: Time delay for embedding
        E: Embedding dimension
        lib_sizes: Library sizes to test convergence (default: 10 evenly spaced)

    Returns:
        List of {lib_size, rho_xy, rho_yx} where rho is Pearson correlation
        of cross-mapped predictions. If rho increases with lib_size, causation exists.
    """
    x_arr = np.array(x, dtype=float)
    y_arr = np.array(y, dtype=float)
    n = len(x_arr)

    if n < E * tau + 10:
        return []

    if lib_sizes is None:
        min_lib = E * tau + 2
        max_lib = n - E * tau
        if max_lib <= min_lib:
            return []
        lib_sizes = list(np.linspace(min_lib, max_lib, min(10, max_lib - min_lib)).astype(int))

    results = []
    for L in lib_sizes:
        rho_xy = _ccm_one_direction(x_arr, y_arr, tau, E, L)
        rho_yx = _ccm_one_direction(y_arr, x_arr, tau, E, L)
        results.append({"lib_size": int(L), "rho_xy": round(rho_xy, 4), "rho_yx": round(rho_yx, 4)})

    return results


def _ccm_one_direction(x: np.ndarray, y: np.ndarray, tau: int, E: int, L: int) -> float:
    """Cross-map from x's shadow manifold to predict y."""
    n = len(x)
    # Build shadow manifold from x
    indices = list(range((E - 1) * tau, min(L, n)))
    if len(indices) < E + 1:
        return 0.0

    manifold = np.array([[x[i - j * tau] for j in range(E)] for i in indices])

    # For each point, find E+1 nearest neighbors and cross-map to y
    y_actual = []
    y_predicted = []

    for idx, point in enumerate(manifold):
        dists = np.linalg.norm(manifold - point, axis=1)
        dists[idx] = np.inf  # exclude self
        nn_indices = np.argsort(dists)[:E + 1]

        nn_dists = dists[nn_indices]
        min_dist = nn_dists[0]
        if min_dist == 0:
            weights = np.zeros(E + 1)
            weights[0] = 1.0
        else:
            weights = np.exp(-nn_dists / min_dist)

        weight_sum = weights.sum()
        if weight_sum == 0:
            continue
        weights /= weight_sum

        # Cross-map: predict y using neighbors' y values
        target_indices = [indices[j] for j in nn_indices]
        y_hat = sum(w * y[ti] for w, ti in zip(weights, target_indices))

        y_actual.append(y[indices[idx]])
        y_predicted.append(y_hat)

    if len(y_actual) < 3:
        return 0.0

    # Pearson correlation
    corr = np.corrcoef(y_actual, y_predicted)[0, 1]
    return float(corr) if not np.isnan(corr) else 0.0


def ccm_convergence_score(x: list[float], y: list[float], tau: int = 1, E: int = 3) -> float:
    """Single scalar: does CCM skill converge (increase) with library size?

    Returns:
        Score in [-1, 1]. Positive = convergent (causal coupling = coordination).
        Negative = divergent (spurious correlation = organic).
        Near zero = no detectable coupling.
    """
    results = ccm(x, y, tau, E)
    if len(results) < 3:
        return 0.0

    # Check if rho increases with library size (convergence)
    rhos_xy = [r["rho_xy"] for r in results]
    rhos_yx = [r["rho_yx"] for r in results]

    # Slope of rho vs lib_size (positive slope = convergence)
    lib_sizes = [r["lib_size"] for r in results]
    slope_xy = _slope(lib_sizes, rhos_xy)
    slope_yx = _slope(lib_sizes, rhos_yx)

    # Average of both directions, scaled
    return round((slope_xy + slope_yx) / 2, 4)


def _slope(x: list, y: list) -> float:
    """Simple linear regression slope."""
    n = len(x)
    if n < 2:
        return 0.0
    x_arr = np.array(x, dtype=float)
    y_arr = np.array(y, dtype=float)
    x_mean = x_arr.mean()
    y_mean = y_arr.mean()
    num = ((x_arr - x_mean) * (y_arr - y_mean)).sum()
    den = ((x_arr - x_mean) ** 2).sum()
    return float(num / den) if den != 0 else 0.0
