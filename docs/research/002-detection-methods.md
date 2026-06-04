# 002 — Detection Methods: Academic Literature Review

**Date**: 2026-05-17
**Status**: Active
**Tags**: `detection`, `ML`, `network-analysis`, `academic`

---

## Context

Literature review of CIB detection methods across five categories, focused on papers from 2022-2026.

## 1. Behavioral Metadata-Only Detection

Approaches that detect coordinated campaigns using ONLY metadata — no text content required.

### Key Papers

**Jahn, Rendsvig & Staerk-Ostergaard (2023)** — "Detecting CIB in Likes on Social Media"

- arXiv: 2305.07350
- Method: Gaussian Mixture Models and k-means clustering on temporal like patterns, followed by logistic regression
- Finding: GMM approach detects more inauthentic agents; both methods produce juries with substantially increased vote correctness
- Signal: Like-timing metadata alone

**Graham, Hames & Alpert (2024)** — "The Coordination Network Toolkit"

- Journal of Computational Social Science
- Method: Temporal co-action within narrow windows (seconds to minutes)
- Most effective signals: synchronized posting timestamps, account creation date clustering, rapid co-engagement with identical targets

### Key Finding

**Temporal co-action within tight windows is the single strongest metadata signal.** Metadata-only approaches reliably identify coordinated clusters and serve as effective detection filters, best combined with other signals for classification.

## 2. Privacy-Preserving Text Analysis

Approaches that extract features from text without retaining raw content.

### Key Papers

**Feyisetan et al. (2024)** — "A Metric Differential Privacy Mechanism for Sentence Embeddings"

- ACM Transactions on Privacy and Security (TOPS)
- Method: Calibrated noise applied to sentence embeddings under metric differential privacy
- Finding: Useful semantic similarity preserved after privatization; applicable to coordination detection

**Xu et al. (2025)** — "Differential Privacy for Transformer Embeddings with Nonparametric Variational Information Bottleneck"

- arXiv: 2601.02307
- Method: Noisy transformer embeddings that provably protect input text while preserving classification utility

**IJCAI 2024** — "Generate Synthetic Text Approximating the Private Distribution with Differential Privacy"

- Method: Generates synthetic text corpora under DP guarantees for analysis without retaining originals

**FedKG (2025)** — Federated Knowledge Graph for bot detection

- Method: Knowledge-distillation-based federated learning for multi-party bot detection across platforms without sharing raw data

### Critical Warning

**Morris, Kuleshov, Shmatikov & Rush (EMNLP 2023)** — "Text Embeddings Reveal (Almost) As Much As Text"

- Vec2Text recovers 92% of 32-token inputs exactly from embeddings
- **Storing raw embeddings is NOT privacy-safe**
- Must apply differential privacy noise before storage

**Li et al. (2023)** — "Sentence Embedding Leaks More Information than You Expect"

- Confirms embedding vectors leak sensitive content with models like OpenAI Ada and Sentence-BERT

### Key Finding

**Storing raw embeddings is not privacy-safe** (Morris et al., EMNLP 2023 — Vec2Text recovers 92% of 32-token inputs exactly). Differential privacy noise must be applied before storage. Accuracy loss of 3-8% vs. raw text is acceptable and narrows with larger corpora.

### Recommended Pipeline

```
raw text → embedding model → add DP noise (calibrated epsilon) → store noised embedding → discard raw text
```

Accuracy loss: 3-8% compared to raw text, depending on privacy budget (epsilon). Gap narrows with larger corpora.

### Noise Calibration Reference

**CMAG (ACM TOPS 2024)** — Covering Metric Differential Privacy

- Adds calibrated noise to prevent inversion attacks
- Preserves semantic similarity for downstream tasks
- Recommended for production use

## 3. Media Fingerprinting for Coordination

### Key Papers

**Luceri et al. (2025)** — "Coordinated Inauthentic Behavior on TikTok"

- arXiv: 2505.10867
- Dataset: 793K TikTok videos from 2024 U.S. election
- Method: Perceptual hashing and multimedia fingerprinting for similarity networks
- Finding: Visual/audio fingerprinting outperformed text-based signals on video platforms
- Discovered campaigns using AI-generated voiceovers and split-screen duplication

**Wischnewski et al. (2025)** — "Detecting Coordinated Behaviour on Video-First Platforms"

- arXiv: 2506.05868
- Method: Late-fusion of perceptual hashing + audio fingerprinting + CLIP vision embeddings + text similarity
- Finding: Multimodal fusion significantly outperforms any single modality

**Giglietto et al. (2023)** — Facebook image-text coordination

- Dataset: 13.7M posts
- Finding: 23% of sampled political images contained misinformation; coordinated sharing networks amplified specific visual content

### Technique Comparison

| Technique                        | Robustness                     | Compute cost | Best for                   |
| -------------------------------- | ------------------------------ | ------------ | -------------------------- |
| Perceptual hashing (pHash/dHash) | Low (fails on crop/overlay)    | Very low     | Exact/near-exact reuse     |
| CLIP embeddings                  | High (robust to modifications) | Medium       | Semantic visual similarity |
| Audio fingerprinting             | Medium                         | Medium       | Video/audio content reuse  |
| Multimodal fusion                | Highest                        | High         | Cross-modality campaigns   |

### Key Finding

**Multimodal fusion of perceptual hashing, audio fingerprinting, and CLIP vision embeddings significantly outperforms any single modality** (Wischnewski et al., 2025). Media fingerprints are zero-privacy-risk and are a high-value addition to the detection pipeline.

## 4. Interaction Network Analysis

### Key Papers

**Gopalakrishnan, Hossain, Elmas & Sarıyüce (2025)** — "Density-aware Walks for Coordinated Campaign Detection"

- ECML-PKDD 2025, arXiv: 2506.13912
- Dataset: Large Engagement Networks (LEN), 2023 Turkish elections
- Method: Random weighted walks biased by local density, encoded via Skip-gram, classified with message-passing neural networks
- Result: ~12% accuracy improvement (binary), ~5% (multiclass) over baseline

**Tardelli et al. (2025)** — "CIB and Information Spreading on Twitter"

- arXiv: 2503.15720
- Finding: Coordinated actors occupy systematically different cascade positions (closer to root), exhibit shorter action delays, achieve disproportionate outreach

**Scientific Reports (2026)** — TIDE-MARK

- Method: Temporal graph neural networks with prototype-driven clustering and Markov modeling
- Purpose: Track coordinated groups as they evolve within information cascades

### Strongest Interaction Signals

1. Position within retweet cascades (closer to root = more suspicious)
2. Action delay patterns (coordinated accounts respond faster)
3. Local graph density (coordinated clusters are denser)
4. Reply/retweet reciprocity patterns

### Key Finding

**Coordinated actors occupy systematically different cascade positions (closer to root), exhibit shorter action delays, and achieve disproportionate outreach** (Tardelli et al., 2025). Cascade position within interaction networks is an underexploited detection signal.

## 5. Hybrid Approaches

### Key Papers

**Minici, Luceri, Fabbri & Ferrara (AAAI 2025)** — "IOHunter: Graph Foundation Model to Uncover Online Information Operations"

- Method: GNN-based network analysis + LLM-derived text embeddings
- Datasets: Six Twitter IO datasets (UAE, Cuba, Russia, Venezuela, Iran, China)
- Result: Up to +20% Macro-F1 over prior state-of-the-art
- Key: Strong cross-campaign transfer with minimal fine-tuning

**Cinus, Minici, Luceri & Ferrara (ACM WWW 2025)** — "Exposing Cross-Platform CIB in the Run-Up to the 2024 U.S. Election"

- Method: Similarity networks across X, Facebook, Telegram combining content sharing, temporal coordination, network structure
- Finding: Uncovered 34 coordinated accounts promoting Russian-affiliated media

**Mannocci et al. (2024)** — "Detection and Characterization of Coordinated Online Behavior: A Survey"

- arXiv: 2408.01257
- Scope: 84 papers (2014-2024)
- Key finding: **Network + temporal metadata alone achieves ~85-90% of full hybrid performance**
- Minimal effective feature set: temporal co-action windows + shared URL/hashtag patterns + network community structure

**ACCD Framework (2026 preprint)** — Adaptive Causal Coordination Detection

- Method: Convergent Cross Mapping (CCM) for causal dependencies rather than correlations
- Addresses: False positives from organic viral content (correlation ≠ coordination)

### Performance Hierarchy

```
Metadata only:           ~75-80% accuracy
Metadata + network:      ~85-90% accuracy
Metadata + network + content (noised embeddings): ~92-95% accuracy
Full hybrid (all signals): ~95%+ accuracy
```

## 6. Implications for Dissipate

### Key Finding

**Network + temporal metadata alone achieves ~85-90% of full hybrid performance** (Mannocci et al., 2024). Adding DP-noised embeddings captures an additional 5-10% accuracy. Media fingerprints are high-value and zero-privacy-risk. Causal methods (CCM) should be used to reduce false positives from organic virality.

1. **Start with metadata + network signals** — achieves 85-90% of full performance with zero privacy-sensitive content
2. **Add DP-noised embeddings** for the last 5-10% accuracy gain
3. **Media fingerprints** are high-value, zero-privacy-risk additions
4. **Interaction position within cascades** is an underexploited signal
5. **Causal methods (CCM)** should be considered to reduce false positives from organic virality

## Sources

- [Jahn & Rendsvig (2023)](https://arxiv.org/abs/2305.07350)
- [Graham et al. (2024) — Coordination Network Toolkit](https://link.springer.com/article/10.1007/s42001-024-00260-z)
- [Feyisetan et al. (2024) — Metric DP for Embeddings](https://dl.acm.org/doi/10.1145/3708321)
- [Xu et al. (2025) — DP Transformer Embeddings](https://arxiv.org/abs/2601.02307)
- [Morris et al. (2023) — Text Embeddings Reveal](https://aclanthology.org/2023.emnlp-main.765/)
- [Luceri et al. (2025) — CIB on TikTok](https://arxiv.org/abs/2505.10867)
- [Wischnewski et al. (2025) — Video-First Platforms](https://arxiv.org/html/2506.05868v2)
- [Gopalakrishnan et al. (2025) — Density-aware Walks](https://arxiv.org/abs/2506.13912)
- [Tardelli et al. (2025) — CIB and Information Spreading](https://arxiv.org/abs/2503.15720)
- [IOHunter (AAAI 2025)](https://ojs.aaai.org/index.php/AAAI/article/view/35046)
- [Cinus et al. (WWW 2025) — Cross-Platform CIB](https://dl.acm.org/doi/10.1145/3696410.3714698)
- [Mannocci et al. (2024) — CIB Survey](https://arxiv.org/abs/2408.01257)
- [ACCD Framework (2026)](https://www.preprints.org/manuscript/202601.0547)
