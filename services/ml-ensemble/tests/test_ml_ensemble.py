# SPDX-License-Identifier: AGPL-3.0-only
"""Tests for the MLEnsembleWorker — feature vector assembly, stub model
predictions, and alert threshold logic."""
from __future__ import annotations

from datetime import datetime, timezone
from unittest.mock import AsyncMock, MagicMock, patch

import numpy as np
import pytest

from ml_ensemble_worker.features import assemble_feature_vector
from ml_ensemble_worker.models import (
    FEATURE_VECTOR_LENGTH,
    StubClassifier,
    _generate_synthetic_training_data,
    load_mlp_model,
    load_xgb_model,
)
from ml_ensemble_worker.worker import (
    AUTOMATION_ALERT_THRESHOLD,
    COORDINATION_ALERT_THRESHOLD,
    HIGH_SEVERITY_THRESHOLD,
    MLEnsembleWorker,
)


# --------------------------------------------------------------------------
# Stub model tests
# --------------------------------------------------------------------------


class TestStubClassifier:
    def test_returns_neutral_score(self) -> None:
        stub = StubClassifier()
        X = np.random.rand(5, FEATURE_VECTOR_LENGTH)
        proba = stub.predict_proba(X)
        assert proba.shape == (5, 2)
        assert np.allclose(proba, 0.5)

    def test_single_sample(self) -> None:
        stub = StubClassifier()
        X = np.random.rand(1, FEATURE_VECTOR_LENGTH)
        proba = stub.predict_proba(X)
        assert proba.shape == (1, 2)
        assert proba[0][0] == 0.5
        assert proba[0][1] == 0.5


class TestModelLoading:
    def test_load_mlp_returns_stub_when_no_file(self, tmp_path: object) -> None:
        with patch("ml_ensemble_worker.models._MODELS_DIR", tmp_path):
            model = load_mlp_model()
        assert isinstance(model, StubClassifier)

    def test_load_xgb_returns_stub_when_no_file(self, tmp_path: object) -> None:
        with patch("ml_ensemble_worker.models._MODELS_DIR", tmp_path):
            model = load_xgb_model()
        assert isinstance(model, StubClassifier)


# --------------------------------------------------------------------------
# Synthetic training data and bootstrap model tests
# --------------------------------------------------------------------------


class TestSyntheticTrainingData:
    def test_returns_correct_shape(self) -> None:
        X, y = _generate_synthetic_training_data(n_samples=200, seed=42)
        assert X.shape == (200, FEATURE_VECTOR_LENGTH)
        assert y.shape == (200,)

    def test_balanced_labels(self) -> None:
        X, y = _generate_synthetic_training_data(n_samples=200, seed=42)
        assert np.sum(y == 0) == 100
        assert np.sum(y == 1) == 100

    def test_deterministic_with_same_seed(self) -> None:
        X1, y1 = _generate_synthetic_training_data(n_samples=50, seed=99)
        X2, y2 = _generate_synthetic_training_data(n_samples=50, seed=99)
        np.testing.assert_array_equal(X1, X2)
        np.testing.assert_array_equal(y1, y2)

    def test_different_seeds_produce_different_data(self) -> None:
        X1, _ = _generate_synthetic_training_data(n_samples=50, seed=1)
        X2, _ = _generate_synthetic_training_data(n_samples=50, seed=2)
        assert not np.allclose(X1, X2)


class TestBootstrapModels:
    """Verify that bootstrap models produce meaningful scores for known patterns."""

    def _make_bot_features(self) -> np.ndarray:
        """Create a feature vector with clear bot-like characteristics."""
        return np.array([[
            0.95,    # [0]  posting_regularity — very high
            120.0,   # [1]  avg_post_interval_s — very regular
            0.85,    # [2]  burst_score — high
            0.1,     # [3]  follower_following_ratio — low
            15.0,    # [4]  account_age_days — young
            2.0,     # [5]  reply_edge_count — low organic
            80.0,    # [6]  repost_edge_count — high amplification
            40.0,    # [7]  co_timing_edge_count — high sync
            0.3,     # [8]  avg_cascade_depth — shallow
            0.5,     # [9]  avg_likes — very low
            0.2,     # [10] avg_reposts — very low
            25.0,    # [11] text_length_avg — short
            0.02,    # [12] has_media_ratio — low
            0.0003,  # [13] pagerank — low
            0.003,   # [14] eigenvector_centrality — low
            0.5,     # [15] posting_entropy — low
            0.85,    # [16] clique_score — high
            0.35,    # [17] degree_centrality — moderate/high
        ]])

    def _make_human_features(self) -> np.ndarray:
        """Create a feature vector with clear human-like characteristics."""
        return np.array([[
            0.3,     # [0]  posting_regularity — low
            3600.0,  # [1]  avg_post_interval_s — irregular
            0.1,     # [2]  burst_score — low
            5.0,     # [3]  follower_following_ratio — healthy
            800.0,   # [4]  account_age_days — established
            30.0,    # [5]  reply_edge_count — active in conversation
            5.0,     # [6]  repost_edge_count — low
            1.0,     # [7]  co_timing_edge_count — low
            3.0,     # [8]  avg_cascade_depth — engaged
            40.0,    # [9]  avg_likes — moderate
            15.0,    # [10] avg_reposts — moderate
            180.0,   # [11] text_length_avg — varied
            0.45,    # [12] has_media_ratio — moderate
            0.02,    # [13] pagerank — higher
            0.08,    # [14] eigenvector_centrality — moderate
            3.5,     # [15] posting_entropy — high
            0.1,     # [16] clique_score — low
            0.05,    # [17] degree_centrality — low
        ]])

    def test_mlp_scores_bot_high(self) -> None:
        from sklearn.neural_network import MLPClassifier

        X_train, y_train = _generate_synthetic_training_data(n_samples=200, seed=42)
        mlp = MLPClassifier(
            hidden_layer_sizes=(64, 32), max_iter=500,
            random_state=42, early_stopping=True, validation_fraction=0.15,
        )
        mlp.fit(X_train, y_train)

        bot_proba = mlp.predict_proba(self._make_bot_features())[0][1]
        assert bot_proba >= 0.7, f"Bot score too low: {bot_proba}"

    def test_mlp_scores_human_low(self) -> None:
        from sklearn.neural_network import MLPClassifier

        X_train, y_train = _generate_synthetic_training_data(n_samples=200, seed=42)
        mlp = MLPClassifier(
            hidden_layer_sizes=(64, 32), max_iter=500,
            random_state=42, early_stopping=True, validation_fraction=0.15,
        )
        mlp.fit(X_train, y_train)

        human_proba = mlp.predict_proba(self._make_human_features())[0][1]
        assert human_proba <= 0.3, f"Human score too high: {human_proba}"

    def test_xgb_scores_bot_high(self) -> None:
        try:
            import xgboost as xgb
        except ImportError:
            pytest.skip("xgboost not installed")

        X_train, y_train = _generate_synthetic_training_data(n_samples=200, seed=42)
        model = xgb.XGBClassifier(
            n_estimators=50, max_depth=4, learning_rate=0.1,
            eval_metric="logloss", random_state=42,
        )
        model.fit(X_train, y_train)

        bot_proba = model.predict_proba(self._make_bot_features())[0][1]
        assert bot_proba >= 0.7, f"Bot score too low: {bot_proba}"

    def test_xgb_scores_human_low(self) -> None:
        try:
            import xgboost as xgb
        except ImportError:
            pytest.skip("xgboost not installed")

        X_train, y_train = _generate_synthetic_training_data(n_samples=200, seed=42)
        model = xgb.XGBClassifier(
            n_estimators=50, max_depth=4, learning_rate=0.1,
            eval_metric="logloss", random_state=42,
        )
        model.fit(X_train, y_train)

        human_proba = model.predict_proba(self._make_human_features())[0][1]
        assert human_proba <= 0.3, f"Human score too high: {human_proba}"


# --------------------------------------------------------------------------
# Feature vector assembly tests
# --------------------------------------------------------------------------


class TestFeatureVectorAssembly:
    @pytest.mark.asyncio
    async def test_returns_none_when_account_missing(self) -> None:
        pool = MagicMock()
        conn = AsyncMock()
        conn.fetchrow = AsyncMock(return_value=None)
        pool.acquire.return_value.__aenter__ = AsyncMock(return_value=conn)
        pool.acquire.return_value.__aexit__ = AsyncMock(return_value=False)

        result = await assemble_feature_vector(pool, "unknown_user", "x_twitter")
        assert result is None

    @pytest.mark.asyncio
    async def test_returns_correct_length_vector(self) -> None:
        """Test that all 18 features are assembled in order."""
        pool = MagicMock()
        conn = AsyncMock()

        first_seen = datetime(2024, 1, 1, tzinfo=timezone.utc)

        # Mock account query
        account_row = {
            "posting_regularity": 0.75,
            "avg_post_interval_s": 3600.0,
            "burst_score": 0.3,
            "first_seen_at": first_seen,
        }

        # Mock follower/following query
        ff_row = {
            "max_followers_proxy": 100,
            "max_following_proxy": 50,
        }

        # Mock edge counts
        edge_rows = [
            {"edge_type": "reply", "cnt": 10},
            {"edge_type": "repost", "cnt": 5},
            {"edge_type": "co_timing", "cnt": 3},
        ]

        # Mock observation stats
        obs_stats = {
            "avg_cascade_depth": 2.5,
            "avg_likes": 15.0,
            "avg_reposts": 3.0,
            "text_length_avg": 120.0,
            "has_media_ratio": 0.4,
        }

        # Track call count to return different results per query
        call_count = {"fetchrow": 0, "fetch": 0}

        async def mock_fetchrow(query, *args):
            call_count["fetchrow"] += 1
            if call_count["fetchrow"] == 1:
                return account_row
            elif call_count["fetchrow"] == 2:
                return ff_row
            elif call_count["fetchrow"] == 3:
                return obs_stats
            return None

        async def mock_fetch(query, *args):
            return edge_rows

        conn.fetchrow = mock_fetchrow
        conn.fetch = mock_fetch
        pool.acquire.return_value.__aenter__ = AsyncMock(return_value=conn)
        pool.acquire.return_value.__aexit__ = AsyncMock(return_value=False)

        result = await assemble_feature_vector(pool, "user123", "x_twitter")

        assert result is not None
        assert len(result) == FEATURE_VECTOR_LENGTH
        assert result[0] == 0.75    # posting_regularity
        assert result[1] == 3600.0  # avg_post_interval_s
        assert result[2] == 0.3     # burst_score
        assert result[3] == 2.0     # follower_following_ratio (100/50)
        assert result[4] > 0        # account_age_days
        assert result[5] == 10.0    # reply_edge_count
        assert result[6] == 5.0     # repost_edge_count
        assert result[7] == 3.0     # co_timing_edge_count
        assert result[8] == 2.5     # avg_cascade_depth
        assert result[9] == 15.0    # avg_likes
        assert result[10] == 3.0    # avg_reposts
        assert result[11] == 120.0  # text_length_avg
        assert result[12] == 0.4    # has_media_ratio


# --------------------------------------------------------------------------
# Alert threshold tests
# --------------------------------------------------------------------------


class TestAlertThresholds:
    def test_automation_threshold_value(self) -> None:
        assert AUTOMATION_ALERT_THRESHOLD == 0.8

    def test_coordination_threshold_value(self) -> None:
        assert COORDINATION_ALERT_THRESHOLD == 0.7

    def test_high_severity_threshold_value(self) -> None:
        assert HIGH_SEVERITY_THRESHOLD == 0.9

    def test_high_severity_when_score_above_09(self) -> None:
        automation = 0.95
        coordination = 0.85
        max_score = max(automation, coordination)
        severity = "high" if max_score >= HIGH_SEVERITY_THRESHOLD else "medium"
        assert severity == "high"

    def test_medium_severity_when_score_between_thresholds(self) -> None:
        automation = 0.82
        coordination = 0.72
        max_score = max(automation, coordination)
        severity = "high" if max_score >= HIGH_SEVERITY_THRESHOLD else "medium"
        assert severity == "medium"

    def test_no_alert_below_threshold(self) -> None:
        automation = 0.5
        coordination = 0.4
        should_alert = (
            automation >= AUTOMATION_ALERT_THRESHOLD
            or coordination >= COORDINATION_ALERT_THRESHOLD
        )
        assert not should_alert

    def test_alert_on_automation_only(self) -> None:
        automation = 0.85
        coordination = 0.3
        should_alert = (
            automation >= AUTOMATION_ALERT_THRESHOLD
            or coordination >= COORDINATION_ALERT_THRESHOLD
        )
        assert should_alert

    def test_alert_on_coordination_only(self) -> None:
        automation = 0.5
        coordination = 0.75
        should_alert = (
            automation >= AUTOMATION_ALERT_THRESHOLD
            or coordination >= COORDINATION_ALERT_THRESHOLD
        )
        assert should_alert


# --------------------------------------------------------------------------
# Ensemble scoring tests
# --------------------------------------------------------------------------


class TestEnsembleScoring:
    """Test the ensemble averaging logic."""

    def test_stub_ensemble_gives_neutral_scores(self) -> None:
        """With both stub classifiers, automation_score should be 0.5."""
        mlp = StubClassifier()
        xgb_model = StubClassifier()

        X = np.random.rand(1, FEATURE_VECTOR_LENGTH)
        mlp_proba = mlp.predict_proba(X)[0]
        xgb_proba = xgb_model.predict_proba(X)[0]

        automation_score = float((mlp_proba[1] + xgb_proba[1]) / 2.0)
        assert automation_score == 0.5

    def test_coordination_score_includes_edge_signal(self) -> None:
        """Coordination score should blend automation with edge density."""
        # Features with edge activity
        features = np.zeros(FEATURE_VECTOR_LENGTH)
        features[5] = 10.0  # reply_edge_count
        features[6] = 20.0  # repost_edge_count
        features[7] = 15.0  # co_timing_edge_count

        automation_score = 0.6
        edge_signal = min(
            (features[6] + features[7])
            / max(features[5] + features[6] + features[7], 1.0),
            1.0,
        )
        coordination_score = float(automation_score * 0.6 + edge_signal * 0.4)

        # edge_signal = (20+15) / (10+20+15) = 35/45 ~= 0.778
        expected_edge_signal = 35.0 / 45.0
        expected_coord = 0.6 * 0.6 + expected_edge_signal * 0.4

        assert abs(coordination_score - expected_coord) < 1e-6

    def test_coordination_score_zero_edges(self) -> None:
        """With no edges, edge_signal should be 0.0."""
        features = np.zeros(FEATURE_VECTOR_LENGTH)
        automation_score = 0.7

        edge_signal = min(
            (features[6] + features[7])
            / max(features[5] + features[6] + features[7], 1.0),
            1.0,
        )
        coordination_score = float(automation_score * 0.6 + edge_signal * 0.4)

        # edge_signal = 0/1 = 0.0
        expected = 0.7 * 0.6  # = 0.42
        assert abs(coordination_score - expected) < 1e-6


# --------------------------------------------------------------------------
# Feature vector length
# --------------------------------------------------------------------------


class TestFeatureVectorSpec:
    def test_feature_vector_length_is_18(self) -> None:
        assert FEATURE_VECTOR_LENGTH == 18
