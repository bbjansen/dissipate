# SPDX-License-Identifier: AGPL-3.0-only
"""Model loading and stub creation for the ML ensemble.

Note: sklearn models require pickle serialization. These model files
are produced by our own training pipeline — not untrusted external data.
"""
from __future__ import annotations

import os
import pickle
from pathlib import Path

import numpy as np
import structlog
from sklearn.neural_network import MLPClassifier

log = structlog.get_logger()

_MODELS_DIR = Path(os.environ.get("MODELS_DIR", "models"))

# Feature vector length per spec section 2.8
# Extended from 13 to 18 with graph metrics + entropy features
FEATURE_VECTOR_LENGTH = 18
LEGACY_FEATURE_VECTOR_LENGTH = 13


class StubClassifier:
    """Returns a neutral 0.5 score for every input.

    Used when real model files are not yet available.
    """

    def predict_proba(self, X: np.ndarray) -> np.ndarray:
        n = X.shape[0]
        return np.full((n, 2), 0.5)


def _generate_synthetic_training_data(
    n_samples: int = 200,
    seed: int = 42,
) -> tuple[np.ndarray, np.ndarray]:
    """Generate synthetic training data representing known bot and human patterns.

    Bootstrapped synthetic data — to be replaced with models trained on real
    labeled data once sufficient ground-truth labels are available.

    Feature order (must match features.py):
        [0]  posting_regularity          — bots: high (0.8-1.0), humans: variable (0.1-0.6)
        [1]  avg_post_interval_s         — bots: very regular (30-300s), humans: irregular (600-7200s)
        [2]  burst_score                 — bots: high bursts (0.6-1.0), humans: low (0.0-0.3)
        [3]  follower_following_ratio    — bots: low (0.01-0.5), humans: varied (0.5-10.0)
        [4]  account_age_days            — bots: young (1-90), humans: older (90-2000)
        [5]  reply_edge_count            — bots: low organic replies (0-5), humans: moderate (5-50)
        [6]  repost_edge_count           — bots: high reposts (20-100), humans: low (0-15)
        [7]  co_timing_edge_count        — bots: high co-timing (10-60), humans: low (0-5)
        [8]  avg_cascade_depth           — bots: shallow (0-1), humans: deeper (1-5)
        [9]  avg_likes                   — bots: very low (0-2), humans: varied (2-100)
        [10] avg_reposts                 — bots: very low (0-1), humans: varied (1-50)
        [11] text_length_avg             — bots: short/uniform (10-50), humans: varied (50-280)
        [12] has_media_ratio             — bots: low (0-0.1), humans: moderate (0.2-0.7)
        [13] pagerank                    — bots: low (0-0.001), humans: higher (0.001-0.05)
        [14] eigenvector_centrality      — bots: low (0-0.01), humans: varied (0.01-0.2)
        [15] posting_entropy             — bots: low entropy (0-1.5), humans: higher (2.0-5.0)
        [16] clique_score                — bots: high (0.6-1.0), humans: low (0.0-0.3)
        [17] degree_centrality           — bots: moderate/high (0.1-0.5), humans: low (0.0-0.15)

    Returns:
        (X, y): Feature matrix and binary labels (1 = bot, 0 = human).
    """
    rng = np.random.RandomState(seed)
    half = n_samples // 2

    # ── Bot samples (label = 1) ──────────────────────────────────────────
    bots = np.column_stack([
        rng.uniform(0.8, 1.0, half),       # [0]  posting_regularity
        rng.uniform(30, 300, half),         # [1]  avg_post_interval_s
        rng.uniform(0.6, 1.0, half),        # [2]  burst_score
        rng.uniform(0.01, 0.5, half),       # [3]  follower_following_ratio
        rng.uniform(1, 90, half),           # [4]  account_age_days
        rng.uniform(0, 5, half),            # [5]  reply_edge_count
        rng.uniform(20, 100, half),         # [6]  repost_edge_count
        rng.uniform(10, 60, half),          # [7]  co_timing_edge_count
        rng.uniform(0, 1, half),            # [8]  avg_cascade_depth
        rng.uniform(0, 2, half),            # [9]  avg_likes
        rng.uniform(0, 1, half),            # [10] avg_reposts
        rng.uniform(10, 50, half),          # [11] text_length_avg
        rng.uniform(0, 0.1, half),          # [12] has_media_ratio
        rng.uniform(0, 0.001, half),        # [13] pagerank
        rng.uniform(0, 0.01, half),         # [14] eigenvector_centrality
        rng.uniform(0, 1.5, half),          # [15] posting_entropy
        rng.uniform(0.6, 1.0, half),        # [16] clique_score
        rng.uniform(0.1, 0.5, half),        # [17] degree_centrality
    ])

    # ── Human samples (label = 0) ────────────────────────────────────────
    humans = np.column_stack([
        rng.uniform(0.1, 0.6, half),        # [0]  posting_regularity
        rng.uniform(600, 7200, half),        # [1]  avg_post_interval_s
        rng.uniform(0.0, 0.3, half),         # [2]  burst_score
        rng.uniform(0.5, 10.0, half),        # [3]  follower_following_ratio
        rng.uniform(90, 2000, half),         # [4]  account_age_days
        rng.uniform(5, 50, half),            # [5]  reply_edge_count
        rng.uniform(0, 15, half),            # [6]  repost_edge_count
        rng.uniform(0, 5, half),             # [7]  co_timing_edge_count
        rng.uniform(1, 5, half),             # [8]  avg_cascade_depth
        rng.uniform(2, 100, half),           # [9]  avg_likes
        rng.uniform(1, 50, half),            # [10] avg_reposts
        rng.uniform(50, 280, half),          # [11] text_length_avg
        rng.uniform(0.2, 0.7, half),         # [12] has_media_ratio
        rng.uniform(0.001, 0.05, half),      # [13] pagerank
        rng.uniform(0.01, 0.2, half),        # [14] eigenvector_centrality
        rng.uniform(2.0, 5.0, half),         # [15] posting_entropy
        rng.uniform(0.0, 0.3, half),         # [16] clique_score
        rng.uniform(0.0, 0.15, half),        # [17] degree_centrality
    ])

    X = np.vstack([bots, humans])
    y = np.array([1] * half + [0] * half)

    # Shuffle so models don't learn from ordering
    shuffle_idx = rng.permutation(n_samples)
    return X[shuffle_idx], y[shuffle_idx]


def load_mlp_model() -> object:
    """Load the MLP classifier from disk, or return a stub."""
    path = _MODELS_DIR / "bot_mlp.pkl"
    if path.exists():
        log.info("loading_mlp_model", path=str(path))
        with open(path, "rb") as f:
            return pickle.load(f)  # noqa: S301 — own model files only
    log.warning("mlp_model_not_found_using_stub", path=str(path))
    return StubClassifier()


def load_xgb_model() -> object:
    """Load the XGBoost classifier from disk, or return a stub."""
    path = _MODELS_DIR / "bot_xgb.json"
    if path.exists():
        log.info("loading_xgb_model", path=str(path))
        try:
            import xgboost as xgb

            model = xgb.XGBClassifier()
            model.load_model(str(path))
            return model
        except Exception as exc:
            log.warning("xgb_model_load_failed_using_stub", error=str(exc))
            return StubClassifier()
    log.warning("xgb_model_not_found_using_stub", path=str(path))
    return StubClassifier()


def create_stub_models() -> None:
    """Create and save bootstrap model files trained on synthetic data.

    These bootstrap models are trained on synthetic data that encodes known
    bot vs. human signal patterns. They produce meaningful scores (~0.7-0.9
    for bot-like inputs, ~0.1-0.3 for human-like inputs) rather than random
    ~0.5 outputs.

    To be replaced with models trained on real labeled data once sufficient
    ground-truth labels are available.
    """
    _MODELS_DIR.mkdir(parents=True, exist_ok=True)

    X_train, y_train = _generate_synthetic_training_data(n_samples=200, seed=42)

    # Bootstrap MLP
    mlp_path = _MODELS_DIR / "bot_mlp.pkl"
    if not mlp_path.exists():
        mlp = MLPClassifier(
            hidden_layer_sizes=(64, 32),
            max_iter=500,
            random_state=42,
            early_stopping=True,
            validation_fraction=0.15,
        )
        mlp.fit(X_train, y_train)
        with open(mlp_path, "wb") as f:
            pickle.dump(mlp, f)
        log.info("bootstrap_mlp_model_created", path=str(mlp_path))

    # Bootstrap XGBoost
    xgb_path = _MODELS_DIR / "bot_xgb.json"
    if not xgb_path.exists():
        try:
            import xgboost as xgb

            model = xgb.XGBClassifier(
                n_estimators=50,
                max_depth=4,
                learning_rate=0.1,
                eval_metric="logloss",
                random_state=42,
            )
            model.fit(X_train, y_train)
            model.save_model(str(xgb_path))
            log.info("bootstrap_xgb_model_created", path=str(xgb_path))
        except Exception as exc:
            log.warning("bootstrap_xgb_creation_failed", error=str(exc))
