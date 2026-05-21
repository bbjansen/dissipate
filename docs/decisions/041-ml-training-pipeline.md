# ADR-041: ML Training Pipeline

**Date**: 2026-05-19
**Status**: Proposed
**Deciders**: Dissipate Core Team
**Category**: Technical

## Context

Dissipate's ML ensemble (XGBoost + MLP classifiers) is intended to score observations for coordination and automation signals. The ensemble is a component of the feature extraction pipeline, consuming observation features and producing `coordination_score` and `automation_score` values that feed into campaign detection.

Currently, the ensemble uses stub models fitted on synthetic data at startup. Both classifiers return approximately 0.5 probability for all inputs — effectively random noise. The `coordination_score` formula has a normalization bug (`edge_signal` normalization always yields 1.0). All coordination and automation scores in the production system are uninformative.

This is not a software bug — it is the absence of a training pipeline. Without labeled training data, the models cannot be trained. Without a training pipeline, even labeled data cannot be systematically used to produce and deploy updated models. The current state is a known gap, documented here to formalize the requirements and constraints for the training pipeline when it is implemented.

### What Is Missing

**Labeled training data**: The ground truth for coordination detection is confirmed campaigns — sets of accounts that were verified (by Guardian review or staff arbitration) to be participating in coordinated inauthentic behavior. Dissipate has accumulated campaign detections but has not yet built a labeled dataset from confirmed campaigns suitable for supervised training.

**Feature normalization**: The feature extraction pipeline produces features on heterogeneous scales (engagement counts, timing intervals in seconds, embedding cosine similarities in [-1, 1], graph centrality scores). The current stub models receive raw features without normalization. A training pipeline must define and persist feature normalization parameters (mean, standard deviation, min/max) computed from the training set and applied consistently at inference time.

**Training orchestration**: No mechanism exists to trigger model retraining on a schedule or in response to data quality events (e.g., F1 score degradation detected by the evaluation framework). Retrained models must be serialized, versioned, stored, and deployed to the ML ensemble worker without downtime.

**Evaluation loop**: The evaluation framework (design spec Section 12) specifies continuous evaluation of model quality against a held-out test set. This framework is not yet connected to the training pipeline — evaluation metrics are defined in ADR-019 but the recording rules and alerting thresholds for model quality degradation are not configured.

## Decision

Status: **Proposed** — this decision documents the planned approach for the ML training pipeline. Implementation will begin when sufficient labeled campaign data is available.

### Labeled Dataset Construction

Confirmed campaigns (status `confirmed` via Guardian quorum or staff arbitration) serve as positive labels. Observations associated with confirmed campaigns are labeled as coordinated. A stratified sample of observations not associated with any campaign serves as negative labels. The dataset is versioned and stored alongside the trained model artifacts.

### Feature Normalization

Feature normalization parameters are computed from the training dataset and persisted as a JSON artifact alongside the model. The normalization step is applied as a preprocessing stage in both the training pipeline and the inference worker. Normalization method per feature type:

- Count features (engagement counts, post frequency): log1p transformation followed by z-score normalization
- Timing features (inter-post intervals): z-score normalization
- Similarity features (cosine similarity, embedding distance): no transformation (already bounded)
- Graph features (centrality, clustering coefficient): min-max normalization to [0, 1]

### Periodic Retraining

Retraining is triggered on a configurable schedule (initially weekly) and additionally when the evaluation framework detects F1 score degradation exceeding 0.05 from the 7-day rolling baseline. The retraining pipeline:

1. Constructs the labeled dataset from current confirmed campaigns
2. Computes and persists feature normalization parameters
3. Trains XGBoost and MLP classifiers with cross-validation
4. Evaluates against a held-out test set
5. If evaluation metrics meet the deployment threshold, serializes the model and normalization artifacts
6. Publishes a `model.events` message with `model.updated` routing key, triggering the ML ensemble worker to load the new model

### Model Versioning

Each trained model is stored with a version identifier (timestamp + dataset hash) and the normalization parameters used during training. The ML ensemble worker loads the model version specified in a `model.events` message or defaults to the latest version on startup. Rollback is supported by publishing a `model.events` message referencing a previous version.

## Consequences

### Positive

- Formalizing the training pipeline requirements ensures that labeled dataset construction, feature normalization, and evaluation are designed as a coherent system rather than implemented ad-hoc.
- Versioned model artifacts with persisted normalization parameters ensure reproducibility — a given model version applied to the same features will always produce the same scores.
- The `model.events` exchange provides a clean deployment mechanism for updated models without worker restarts or downtime.

### Negative

- Until the training pipeline is implemented, all coordination and automation scores remain uninformative. Downstream consumers (campaign detection, trust scoring) that rely on these scores operate without meaningful ML signal.
- The labeled dataset is derived from Guardian-confirmed campaigns, which introduces a dependency on the Guardian governance layer's accuracy. Incorrectly confirmed campaigns would corrupt the training labels.
- Weekly retraining on a growing dataset will require progressively more compute. GPU resource allocation for training jobs must be planned alongside inference workload in `dissipate-ml`.

### Neutral

- This ADR is status Proposed, not Accepted. It documents intent and design constraints without committing to a specific implementation timeline. The decision will be updated to Accepted when implementation begins.
- The stub models remain in place until the training pipeline produces its first deployment-ready model. No scores are suppressed or hidden — they are simply uninformative, and consumers should not treat them as meaningful until the training pipeline is operational.
