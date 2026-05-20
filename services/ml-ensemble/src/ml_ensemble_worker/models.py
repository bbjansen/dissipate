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
    """Create and save stub model files for development/testing."""
    _MODELS_DIR.mkdir(parents=True, exist_ok=True)

    # Stub MLP
    mlp_path = _MODELS_DIR / "bot_mlp.pkl"
    if not mlp_path.exists():
        mlp = MLPClassifier(hidden_layer_sizes=(32, 16), max_iter=1)
        # Fit on dummy data so it has the right input shape
        X = np.random.rand(10, FEATURE_VECTOR_LENGTH)
        y = np.random.randint(0, 2, 10)
        mlp.fit(X, y)
        with open(mlp_path, "wb") as f:
            pickle.dump(mlp, f)
        log.info("stub_mlp_model_created", path=str(mlp_path))

    # Stub XGBoost
    xgb_path = _MODELS_DIR / "bot_xgb.json"
    if not xgb_path.exists():
        try:
            import xgboost as xgb

            model = xgb.XGBClassifier(
                n_estimators=10,
                max_depth=3,
                eval_metric="logloss",
            )
            X = np.random.rand(10, FEATURE_VECTOR_LENGTH)
            y = np.random.randint(0, 2, 10)
            model.fit(X, y)
            model.save_model(str(xgb_path))
            log.info("stub_xgb_model_created", path=str(xgb_path))
        except Exception as exc:
            log.warning("stub_xgb_creation_failed", error=str(exc))
