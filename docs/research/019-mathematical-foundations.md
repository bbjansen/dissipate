# 019 — Mathematical & Statistical Foundations

**Date**: 2026-05-17
**Status**: Active
**Tags**: `statistics`, `network-analysis`, `information-theory`, `epidemiology`, `time-series`, `detection`, `algorithms`

This document maps the mathematical and statistical techniques from the [evenwicht quantitative methods library](https://github.com/bbjansen/evenwicht) to Dissipate's detection pipeline. Each section identifies the relevant evenwicht chapter, states the key definition or theorem, and explains where and how it applies.

---

## 1. Anomaly Detection — Descriptive Statistics

**Source**: evenwicht Chapter 15 (Descriptive Statistics)

### 1.1 Z-Score for Burst Detection

> **Remark 15.19 (Standardisation and z-scores).**
> The z-score or standardised value of observation xᵢ is:
>
> ```
> zᵢ = (xᵢ − x̄) / s
> ```
>
> where x̄ is the sample mean and s is the sample standard deviation.

**Dissipate application**: The Temporal Feature Worker flags posting-rate bursts using z-scores. For each account, the posting frequency over a rolling window is standardised; a z-score exceeding a configurable threshold (e.g. |z| > 3) triggers a burst-detection flag. This is the primary Layer 1 statistical signal in the analysis engine.

### 1.2 IQR for Robust Outlier Bounds

> **Definition 15.8 (Interquartile range).**
>
> ```
> IQR = Q3 − Q1
> ```
>
> Observations beyond Q3 + 1.5 × IQR or below Q1 − 1.5 × IQR are flagged as outliers. IQR has a 25% breakdown point against outliers, making it robust where z-scores are not.

**Dissipate application**: When account age or follower-count distributions are heavy-tailed (which platform accounts typically are), IQR-based bounds are used in the account-age clustering step in Layer 1. Accounts below the lower whisker of the observed account-age distribution warrant elevated bot-score priors.

### 1.3 Streaming Variance — Welford's Algorithm

> **Algorithm 15.23 (Welford's online algorithm).** Maintains a running mean x̄ₙ and sum of squared deviations M₂ₙ:
>
> ```
> δ  = xₙ − x̄ₙ₋₁
> x̄ₙ = x̄ₙ₋₁ + δ / n
> M₂ₙ = M₂ₙ₋₁ + δ × (xₙ − x̄ₙ)
>
> Sample variance: s² = M₂ₙ / (n − 1)
> ```
>
> Single pass, O(1) space, numerically stable.

**Dissipate application**: The Temporal Feature Worker processes observations from RabbitMQ as a stream. Welford's algorithm computes per-account posting-rate variance without storing the full history, allowing the burst z-score to be updated on every incoming observation. The naive formula `Σxᵢ² − nx̄²` is forbidden — it suffers catastrophic cancellation at large mean values.

---

## 2. Multiple Hypothesis Control — Statistical Inference

**Source**: evenwicht Chapter 16 (Statistical Inference)

### 2.1 Bonferroni Correction

> **Remark 16.27 (Bonferroni Correction for Multiple Testing).**
> When performing m simultaneous hypothesis tests, reject H₀ⱼ only if:
>
> ```
> pⱼ < α / m
> ```
>
> This controls the family-wise error rate (FWER) at level α.

**Dissipate application**: Layer 1 runs four independent co-action tests per observation batch (co-timing, co-URL, text-hash match, co-reply). Without correction, a 5% false-positive rate per test produces a ~18% chance of at least one spurious flag per batch. The Bonferroni threshold α/4 is applied when combining flags into the Layer 1 suspicion score, keeping FWER at target. For very high-volume batches where Bonferroni is too conservative, the Holm–Bonferroni step-down procedure provides a less conservative alternative.

---

## 3. Temporal Pattern Analysis — Time Series

**Source**: evenwicht Chapter 21 (Time Series)

### 3.1 Autocorrelation and Partial Autocorrelation Functions

> **Definition 21.5 (ACF).**
>
> ```
> ρ(h) = γ(h) / γ(0),    γ(h) = Cov(Xₜ, Xₜ₊ₕ)
> ```
>
> **Definition 21.6 (PACF).**
> φₕₕ is the correlation between Xₜ and Xₜ₊ₕ after removing the linear influence of Xₜ₊₁, …, Xₜ₊ₕ₋₁.
>
> **Model identification rule (Remark 21.16 / 21.19):**
>
> - AR(p): ACF decays geometrically, PACF cuts off at lag p.
> - MA(q): ACF cuts off at lag q, PACF decays geometrically.

**Dissipate application**: Coordinated bot campaigns produce characteristic temporal signatures: posting regularity creates strong positive autocorrelation at short lags (ρ(1), ρ(2)); synchronized posting creates cross-account ACF spikes at lag 0. The Temporal Feature Worker computes per-account ACF/PACF over rolling 24-hour windows. AR(1) structure with |φ| > 0.7 is a bot-regularity indicator; human accounts exhibit low or decaying ACF consistent with more irregular posting.

### 3.2 Exponential Smoothing for Adaptive Baselines

> **Definition 21.9 (Simple Exponential Smoothing).**
>
> ```
> ŷₜ₊₁ = α × yₜ + (1 − α) × ŷₜ,    0 < α < 1
> ```
>
> **Definition 21.10 (Holt's linear method).**
> Adds a trend component bₜ updated as `bₜ = β*(ℓₜ − ℓₜ₋₁) + (1 − β*) × bₜ₋₁`.

**Dissipate application**: Platform-wide activity baselines (posts per minute by platform) vary with time of day and week. Rather than a fixed threshold, the burst-detection z-score is computed relative to an exponentially smoothed baseline, with α tuned to respond to genuine activity shifts without over-reacting to short-term spikes. Holt's method is used when a platform shows a consistent growth trend (e.g. Bluesky in its early growth phase).

---

## 4. Behavioral Entropy & Fingerprinting — Information Theory

**Source**: evenwicht Chapter 28 (Information Theory)

### 4.1 Shannon Entropy as Predictability Score

> **Definition 28.2 (Shannon entropy).**
>
> ```
> H(X) = −Σ p(x) log p(x)  =  E[−log p(X)]
> ```
>
> H(X) = 0 iff X is deterministic; H(X) = log n iff X is uniform over n outcomes.

**Dissipate application**: An account's posting-time distribution across hours of the day is modelled as a discrete distribution p. A bot with a fixed posting schedule has low entropy (predictable); a human has higher entropy. The bot-scoring MLP receives H(hour distribution) as a feature. Extreme regularity (H ≈ 0) is a strong bot signal even in the absence of content coordination.

Similarly, H(hashtag distribution) measures narrative diversity. A bot amplifying a narrow campaign has near-zero hashtag entropy; a human account is more dispersed.

### 4.2 KL Divergence for Baseline Deviation Detection

> **Theorem 28.11 (Gibbs' inequality / non-negativity of KL divergence).**
>
> ```
> D_KL(P ‖ Q) = Σ P(x) × log(P(x) / Q(x))  ≥  0
> ```
>
> with equality iff P = Q.

**Dissipate application**: For each account, a baseline behavioral distribution Q is estimated from the first 30 days of observations. A current-window distribution P is computed over a rolling 7-day window. D_KL(P ‖ Q) measures how far the account has drifted from its baseline — a sudden large KL divergence (account hijack, new campaign deployment) triggers an alert and re-scoring. This is more sensitive than a z-score on raw counts because it captures distributional shape changes, not just mean shifts.

### 4.3 Mutual Information for Coordination Detection

> **Definition 28.8 (Mutual information).**
>
> ```
> I(X; Y) = H(X) + H(Y) − H(X, Y)  =  H(X) − H(X | Y)
> ```
>
> I(X; Y) ≥ 0, with equality iff X and Y are independent (Theorem 28.9).

**Dissipate application**: To detect coordination between two accounts without a shared content fingerprint, the mutual information between their posting-time distributions is computed. I(X; Y) > θ (threshold tuned to platform baseline) indicates timing dependence beyond chance. This generalises co-timing detection to softly coordinated accounts that avoid exact timestamp matching while still being driven by a shared external signal (e.g. a centralised bot controller with added jitter).

---

## 5. Campaign Propagation — Epidemiology

**Source**: evenwicht Chapter 30 (Epidemiology)

### 5.1 SIR Model for Cascade Dynamics

> **Definition 30.5 (SIR model).** A closed population of size N is partitioned into Susceptible (S), Infected (I), Removed (R):
>
> ```
> dS/dt = −β × S × I / N
> dI/dt =  β × S × I / N  −  γ × I
> dR/dt =  γ × I
> ```
>
> **Definition 30.8 (Basic reproduction number).**
>
> ```
> R₀ = β / γ
> ```
>
> An epidemic spreads iff R₀ > 1. The effective reproduction number at time t is Rₑ = R₀ × S(t) / N.

**Dissipate application**: Narrative spread through a social network is modelled as an SIR process on the follower graph. Each observation that shares a coordinated narrative is an "infection event". The Temporal Feature Worker estimates R̂₀ from the observed cascade using:

```
R̂₀ ≈ (new adopters in window [t, t + Δt]) / (currently active spreaders)
```

A campaign with R̂₀ > 1 is growing; one with R̂₀ < 1 is self-limiting. This metric feeds Layer 4 campaign confidence scoring and urgency classification. The CCM (Convergent Cross Mapping) step in Layer 2.5 distinguishes genuine causal coupling (R₀ > 1 sustained by coordination) from organic virality (momentary R₀ > 1 that decays without sustained driving).

---

## 6. Graph Analysis — Network Analysis

**Source**: evenwicht Chapter 31 (Network Analysis)

### 6.1 Graph Laplacian

> **Definition 31.6 (Graph Laplacian).**
>
> ```
> L = D − A
> ```
>
> where D is the degree matrix (Dᵢᵢ = deg(i)) and A is the adjacency matrix. L is positive semidefinite. The multiplicity of eigenvalue 0 equals the number of connected components.

**Dissipate application**: The edges table stores the social interaction graph (replies, reposts, co-timing, co-URL links). The Graph Edge Worker computes the Laplacian of the subgraph induced by suspected campaign accounts. The number of near-zero eigenvalues (λ ≈ 0) reveals how many weakly connected clusters are present — essential for confirming whether what appears to be one campaign is actually several loosely coordinated groups.

### 6.2 Walk Counting for Reachability

> **Theorem 31.3 (Walk counting).** The (i, j) entry of Aᵏ equals the number of walks of length k from vertex i to vertex j.

**Dissipate application**: For cascade position analysis, A² counts two-hop influence paths between accounts. Accounts with high (A²)ᵢᵢ (many 2-cycles through self) are heavily embedded in cliques — a structural coordination signature. Computing A² on the sparse subgraph using SparseBLAS is efficient; full eigendecomposition is not needed.

### 6.3 Eigenvector Centrality and PageRank

> **Definition 31.10 (Eigenvector centrality).** The centrality of vertex i is the i-th component of the dominant eigenvector x satisfying:
>
> ```
> A × x = λ_max × x
> ```
>
> **Definition 31.13 (PageRank).**
>
> ```
> π = d × (A × D_out⁻¹) × π  +  (1 − d) / n × 1
> ```
>
> with damping factor d = 0.85 by default.

**Dissipate application**: Eigenvector centrality identifies the core amplifiers within a coordination cluster — accounts whose neighbours are also high-centrality spreaders. PageRank is used for directed retweet/repost graphs where the teleportation term prevents inflated scores in isolated cliques. Both metrics are computed by the Graph Edge Worker and stored as edge features, feeding Layer 3 ML scoring. High-centrality accounts in a bot cluster are prioritised for analyst review.

### 6.4 Spectral Clustering via the Fiedler Vector

> **Definition 31.20 (Fiedler vector).** The eigenvector v₂ corresponding to the second-smallest eigenvalue λ₂ of the Laplacian L.
>
> **Theorem 31.21 (Spectral bisection).** Thresholding v₂ at 0 provides an approximate solution to minimum graph bisection.

**Dissipate application**: Layer 2 uses the Leiden community detection algorithm for its superior resolution-limit handling over Louvain. The Fiedler vector provides a computationally cheaper initial partition for large subgraphs before Leiden is applied, reducing Leiden's search space. The algebraic connectivity λ₂ also serves as a campaign cohesion score: high λ₂ means the cluster is tightly connected; low λ₂ means the "campaign" may be two loosely connected groups that should be separated.

**Implementation note (evenwicht Alg 31.33 warning)**: When λ₂ ≈ λ₁ = 0 (near-disconnected graph), the computed Fiedler vector is numerically unreliable. The Graph Edge Worker must verify λ₂ / λ₃ > 10⁻⁸ before using spectral bisection; otherwise fall back to connected-component labeling.

---

## 7. Cross-Reference to Detection Pipeline

| Mathematical tool                   | Evenwicht ref              | Where used in Dissipate                        |
| ----------------------------------- | -------------------------- | ---------------------------------------------- |
| Z-score burst detection             | Ch.15 Rmk 15.19, Alg 15.23 | Layer 1 temporal; Temporal Feature Worker      |
| IQR outlier bounds                  | Ch.15 Def 15.8             | Layer 1 account-age clustering                 |
| Welford streaming variance          | Ch.15 Alg 15.23            | Temporal Feature Worker (streaming)            |
| Bonferroni correction               | Ch.16 Rmk 16.27            | Layer 1 multi-flag combination                 |
| ACF / PACF                          | Ch.21 Def 21.5–21.6        | Layer 1 posting-regularity signal              |
| Exponential smoothing               | Ch.21 Def 21.9–21.10       | Adaptive baseline for burst z-score            |
| Shannon entropy H(X)                | Ch.28 Def 28.2             | Bot-scoring feature (time, hashtag regularity) |
| KL divergence D_KL(P ‖ Q)           | Ch.28 Thm 28.11            | Account behavioral drift alerting              |
| Mutual information I(X; Y)          | Ch.28 Def 28.8             | Soft coordination detection                    |
| SIR / R₀                            | Ch.30 Def 30.5, 30.8       | Campaign propagation scoring (Layer 4)         |
| Graph Laplacian L = D − A           | Ch.31 Def 31.6             | Cluster cohesion; near-zero eigenvalue count   |
| Walk counting Aᵏ                    | Ch.31 Thm 31.3             | 2-hop clique detection                         |
| Eigenvector centrality              | Ch.31 Def 31.10            | Amplifier identification in cluster            |
| PageRank                            | Ch.31 Def 31.13–31.14      | Directed repost/retweet graph scoring          |
| Fiedler vector / spectral bisection | Ch.31 Def 31.20–31.21      | Layer 2 initial partition; campaign cohesion   |

---

## Sources

- B.P. Welford, "Note on a Method for Calculating Corrected Sums of Squares and Products," _Technometrics_, 4(3), 1962
- Kermack, W.O. & McKendrick, A.G., "A Contribution to the Mathematical Theory of Epidemics," _Proc. Royal Society A_, 115(772), 1927
- Bonferroni, C.E., "Il calcolo delle assicurazioni su gruppi di teste," 1935
- Shannon, C.E., "A Mathematical Theory of Communication," _Bell System Technical Journal_, 27(3), 1948
- Kullback, S. & Leibler, R.A., "On Information and Sufficiency," _Annals of Mathematical Statistics_, 22(1), 1951
- Brin, S. & Page, L., "The Anatomy of a Large-Scale Hypertextual Web Search Engine," _Proc. WWW_, 1998
- Traag, V.A., Waltman, L. & van Eck, N.J., "From Louvain to Leiden," _Scientific Reports_, 9, 2019
- [evenwicht quantitative methods library](https://github.com/bbjansen/evenwicht): Chapters 15, 16, 21, 28, 30, 31 — `docs/domains/`
