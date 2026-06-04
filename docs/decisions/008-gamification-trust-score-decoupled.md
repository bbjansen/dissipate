# ADR-008: Gamification Rank Decoupled from Trust Score

**Date**: 2026-05-17
**Status**: Accepted
**Deciders**: Dissipate Core Team
**Category**: Technical

## Context

Dissipate uses gamification mechanics to sustain contributor engagement: progression ranks (Watcher → Scout → Hunter → Sentinel → Guardian), leaderboards, seasonal challenges, and capability unlocks. Contributors also accumulate a trust score that determines how heavily the detection pipeline weights their submitted observations during aggregation.

The simplest design collapses these into one: a user's rank directly controls their data weight. Higher rank = higher trust weight. This is appealing because it is easy to explain and reduces system complexity.

Research into adversarial attacks on crowdsourced detection systems shows this merged design is a security vulnerability.

**Community Notes vulnerability**: Truong, Wu, Flammini, Menczer & Stewart (arXiv:2511.02615, 2025) demonstrated that as few as 5–20% coordinated bad raters can suppress valid notes in X's Community Notes system by strategically down-rating them. The bridging algorithm is sensitive to in-group bias. An analogous attack on Dissipate: an adversary group earns reputation through legitimate early contributions, achieves a high rank, then pivots to submitting malicious or distorted observations. Under a merged system, their elevated rank directly amplifies the impact of the poisoned data.

**FLTrust (Cao et al., NDSS 2021)**: Byzantine-robust federated learning via trust bootstrapping against a curated ground truth dataset. FLTrust's trust scores are derived from the cosine similarity between a contributor's update and the server's root dataset update — a computation that is completely independent of any gamification state. The paper demonstrates robustness with up to 60% of clients malicious and colluding. This independence is the mechanism's strength.

**FLDetector (Zhang et al., KDD 2022)**: Detects and removes poisoned contributors by tracking the historical consistency of their updates. Consistency scoring over a contributor's recent history of submissions is a trust signal — but it is a function of submission quality, not of rank.

**Reputation stockpiling**: A sophisticated adversary who plays legitimately for long enough will accumulate rank under any gamification system. If rank = trust weight, this represents accumulated adversarial capital that can be deployed in a concentrated attack. Continuous temporal decay on trust score prevents this: old contributions count less, forcing an adversary to maintain consistent legitimate behaviour indefinitely to preserve their weight in the pipeline.

**CoSINT (ACM DIS 2023)** establishes that mission-driven framing and collaboration mechanics sustain long-term engagement more effectively than points/leaderboards alone. This means gamification must deliver real value — capability unlocks, collaborative missions, recognition — independent of data pipeline weight, or it will not function as a retention mechanism.

The trust score formula:

```
trust_score = w1 * acceptance_rate
            + w2 * consistency_score
            + w3 * freshness_score
            + w4 * unique_observation_ratio
            + w5 * cross_validation_bonus
            - decay_factor * days_since_last_contribution
```

Each term is derived from verifiable submission history and cross-validation outcomes, not from gamification state.

## Decision

Gamification rank and trust score are computed independently. Gamification rank does not directly control data pipeline weighting.

**Trust score** is a continuous metric computed from verified submission history: acceptance rate against ground truth, cross-validation consistency with other collectors who observed the same content, temporal freshness (decaying contribution value), unique observation ratio (penalising bulk duplicate submissions), and cross-validation bonuses when the contributor's observations agree with independent collectors. A decay term reduces the weight of older contributions, preventing capital accumulation.

**Gamification rank** is a human-readable status label derived from trust score ranges:

| Rank     | Trust score range | Unlocks                                               |
| -------- | ----------------- | ----------------------------------------------------- |
| Watcher  | 0.0 – 0.2         | Submit observations; view personal dashboard          |
| Scout    | 0.2 – 0.4         | + View basic global statistics                        |
| Hunter   | 0.4 – 0.6         | + Flag suspicious accounts; participate in challenges |
| Sentinel | 0.6 – 0.8         | + Verify detections; access advanced analytics        |
| Guardian | 0.8 – 1.0         | + Review disputed campaigns; mentor new contributors  |

Rank-unlocked capabilities are human review actions — flagging, verification queue participation, mentoring — not multipliers in the data aggregation pipeline. The pipeline uses trust score directly, not rank.

FLTrust-style validation against a curated ground truth dataset of known CIB campaigns is the authoritative weighting mechanism. Trust score calibrates how contributor submissions are aggregated; gamification rank governs what actions contributors can take within the community.

## Consequences

### Positive

- Adversaries cannot exploit gamification to elevate data pipeline weight; a high rank does not amplify the impact of poisoned submissions
- Temporal decay prevents trust capital accumulation — an adversary must maintain consistent legitimate behaviour indefinitely to sustain their pipeline weight, dramatically increasing the cost of a sustained poisoning attack
- FLTrust ground-truth validation remains the authoritative weighting mechanism, independent of any community mechanic
- Rank-unlocked capabilities (flagging, verification) are human review actions that benefit from engaged contributors regardless of trust score — the gamification system delivers real community value without compromising the data pipeline
- Aligns with CoSINT findings: capability unlocks and mission-driven collaboration are stronger long-term engagement drivers than abstract score numbers

### Negative

- More complex to communicate to contributors: a user may hold the Scout rank (trust score 0.3) while their recent submissions are being down-weighted because their consistency score dropped after a period of inactivity; this requires careful UX design to avoid confusion or demotivation
- Two separate metrics increase the system's explanation surface; onboarding materials must clearly distinguish rank (community status, capability access) from trust score (data weight, derived from verifiable submission quality)
- Decay factor tuning requires empirical calibration: too aggressive and active contributors are penalised by short gaps in contribution; too lenient and the anti-stockpiling property is weakened

### Neutral

- Trust score is surfaced to contributors as a separate metric from rank, with per-factor transparency (acceptance rate, consistency, freshness, uniqueness, cross-validation) so contributors understand what drives it and how to improve it
- The weight coefficients (w1–w5) and the decay factor are system parameters subject to revision as the contributor population grows and adversarial patterns become observable
- Gamification seasonal resets (leaderboards, challenges) do not affect trust score; trust score resets only via the decay term on individual contribution history

## Implementation Status

**As of 2026-05-19:**

**Implemented:**

- Trust score and gamification rank are computed independently. The detection pipeline uses only trust score for data weighting, not rank.
- FLTrust cosine similarity validation against a curated ground truth dataset is implemented.
- FLDetector 3-sigma anomaly detection on 30-day rolling history is implemented.
- Temporal decay on trust score is implemented.
- Quarantine logic for low-trust contributors is implemented.
- Rank labels (Watcher through Guardian) are derived from trust score ranges.

**Deviations from ADR:**

- **`cross_validation_bonus` (w5) was removed** from the trust score formula. Its weight has been redistributed across the remaining terms. The ADR formula includes `w5 * cross_validation_bonus` but the implementation does not compute or use this term.
- **Rank threshold values in code differ from ADR values.** The ADR specifies exact trust score ranges per rank (0.0-0.2, 0.2-0.4, etc.). The implemented thresholds have drifted from these values. The rank assignment logic functions correctly but the boundaries do not match the ADR table.
- **Capability gating is display-only.** The ADR specifies that rank unlocks human review actions (flagging, verification queue participation, mentoring). In practice, these capabilities are shown or hidden in the UI based on rank but are not enforced server-side. A user at Watcher rank could invoke Guardian-level API endpoints directly; the API does not validate rank before allowing the action.
- **Freshness score is never recomputed.** The `freshness_score` component is set at initial calculation but is not updated on subsequent trust score recalculations, reducing the temporal decay property's effectiveness.
