# 003 — Privacy, Pseudonymization & Data Engineering

**Date**: 2026-05-17
**Status**: Active
**Tags**: `privacy`, `GDPR`, `pseudonymization`, `data-engineering`, `compliance`

---

## Context

Research on privacy-preserving data collection, pseudonymization strategies, data cleaning, and statistical analysis methods for social media behavioral data.

## 1. Pseudonymization Strategies

### Regulatory Guidance

**EDPB Guidelines 01/2025 on Pseudonymisation** (January 2025)

- Pseudonymized data remains personal data under GDPR as long as any party holds re-identification means
- Simple hashing is insufficient (reversible via rainbow tables/dictionary attacks)
- Advocate General opinion: pseudonymized data shared with a party lacking re-identification keys may not automatically be personal data if re-identification risk is "non-existent or insignificant"

### Why k-Anonymity Alone Fails for Behavioral Data

**Rocher, Hendrickx & de Montjoye (Nature Communications, 2019; cited through 2024)**

- 99.98% of Americans re-identifiable from 15 demographic attributes
- Establishes that k-anonymity is often insufficient for high-dimensional data

**Gadotti et al. (Science Advances, 2024)** — "Anonymization: The imperfect science of using data while preserving privacy"

- k-anonymity, l-diversity, and t-closeness all suffer from the "curse of dimensionality" on behavioral datasets
- Quasi-identifier selection is arbitrary, enabling false claims of anonymity

**Future of Privacy Forum (year unconfirmed)** — "The Curse of Dimensionality"

- Temporal behavioral data (posting times, interaction sequences) functions as a quasi-identifier itself
- Individual behavioral trajectories are highly unique even in small populations
- The sequence of actions becomes an implicit identifier

### Key Finding

**k-anonymity is insufficient for high-dimensional behavioral data.** Simple hashing is reversible via rainbow tables. The recommended stack is: keyed HMAC for identifiers, local differential privacy (epsilon 1-10) for behavioral features, and process-and-discard for raw text. Pseudonymized data remains personal data under GDPR as long as any party holds re-identification means.

### Recommended Approach

1. **Keyed HMAC** for account identifier pseudonymization (not plain hashing)
   - Key rotation schedule tied to data retention policy
   - Separate keys per data partition
2. **Local differential privacy** for behavioral features
   - Noise added on-device (in the extension) before transmission
   - Preserves population-level patterns while protecting individuals
3. **Differential privacy** (epsilon 1-10) over k-anonymity for behavioral data
   - Per NIST SP 800-226 (2025) recommendations
   - Higher epsilon = more utility, less privacy; calibrate per signal type

### GDPR Compliance Framework

| Requirement                      | Implementation                                                     |
| -------------------------------- | ------------------------------------------------------------------ |
| Lawful basis                     | Legitimate interest (Article 6(1)(f)) for public-interest research |
| Data minimization (Art. 5(1)(c)) | Collect only metadata + fingerprints; process-and-discard text     |
| Pseudonymization (Art. 32)       | Keyed HMAC + local DP                                              |
| Consent (extension users)        | Informed opt-in with granular controls                             |
| Third-party data subjects        | Legitimate interest balancing test documented                      |
| Data controller obligations      | Breach notification, DSAR handling, right to deletion              |
| Cross-border transfers           | Standard contractual clauses if processing outside EU              |

## 2. Data Collection Ethics

### ENISA / NIS2 Alignment

**ENISA Cybersecurity Threat Landscape Methodology (updated August 2025)**

- Social media and forums listed as valid external intelligence sources
- Data minimization mandated: "adequate, relevant, and limited to what is necessary"

**NIS2 Technical Implementation Guidance (ENISA, June 2025)** — covers Implementing Regulation (EU) 2024/2690

- Security measures required for entities processing intelligence data
- Applies to the central server infrastructure
- See also research 012 for full ENISA compliance mapping

### Browser Extension Collection Principles

Per GDPR Article 5(1)(c) + EDPB 2025 guidelines:

1. Collect only publicly visible data
2. Minimize attributes captured (metadata over content)
3. Pseudonymize at the point of collection (in the extension, before transmission)
4. Obtain informed consent from extension users (collectors)
5. Consent from observed subjects NOT required for publicly posted content processed under legitimate interest

### Ethical Framework Reference

**Drolsbach & Prietl (ACM CSCW, 2024)** — "OSINT Research Studios"

- Principles: expert supervision, transparency, no subterfuge, anonymization of collected data
- Crowdsourced OSINT collection with novice participants supporting professional investigators

## 3. Data Cleaning Pipeline

### Standard Pipeline for Crowdsourced Feed Data

```
1. Exact deduplication by post ID
   └─ Multiple collectors see the same post; deduplicate on ingest

2. Text normalization (if text is processed in-flight)
   └─ Lowercasing, URL removal, emoji handling, contraction expansion

3. Bot noise filtering
   └─ Behavioral heuristics: posting frequency, account age, follower ratios
   └─ Botometer-style scoring where available

4. Temporal gap interpolation
   └─ Explicit missing-data flags for periods without collector coverage

5. Data quality metrics
   └─ Coverage rate (% of platform activity captured)
   └─ Collector overlap ratio (how many collectors see same content)
   └─ Temporal completeness score (gaps in time series)
```

### Academic References

**Zhang et al. (EMNLP Findings, 2024)** — "Generative Deduplication for Social Media Data Selection"

- Self-supervised generative model for semantic deduplication (beyond exact-match)
- Addresses severe redundancy in social media datasets that causes model bias

**Maneriker et al. (EMNLP, 2024)** — "Enhancing Data Quality through Simple De-duplication"

- Simple deduplication significantly improves downstream model performance

## 4. Statistical Analysis Methods

### Correlation Methods for Coordination Detection

| Method                                  | Use case                            | Strengths                                        | Limitations                       |
| --------------------------------------- | ----------------------------------- | ------------------------------------------------ | --------------------------------- |
| Temporal cross-correlation              | Burst detection between accounts    | Captures time-lagged coordination                | Sensitive to window size          |
| Cosine similarity on behavioral vectors | Profile-level coordination          | Scales well; interpretable                       | Misses temporal dynamics          |
| Gaussian Mixture Models                 | Clustering behavioral profiles      | Soft clustering; handles overlap                 | Requires cluster count estimation |
| Convergent Cross Mapping (CCM)          | Causal coordination vs. correlation | Distinguishes organic virality from coordination | Computationally expensive         |

### Anomaly Detection

| Method                    | Best for                                                      |
| ------------------------- | ------------------------------------------------------------- |
| Z-scores                  | Simple threshold-based outlier detection on posting frequency |
| IQR (Interquartile Range) | Robust outlier detection resistant to extreme values          |
| Isolation Forests         | High-dimensional behavioral anomaly detection                 |
| Bayesian networks         | Campaign attribution with uncertainty quantification          |

### Network Analysis Methods

| Method                                      | Application                                     |
| ------------------------------------------- | ----------------------------------------------- |
| Graph community detection (Louvain, Leiden) | Identifying coordinated clusters                |
| Temporal graph neural networks              | Tracking evolving coordination groups           |
| Random weighted walks (density-aware)       | Campaign detection in large engagement networks |
| Cascade position analysis                   | Distinguishing organic vs. coordinated spread   |

### Key Statistical Reference

**Tardelli et al. (PNAS, 2024)** — "Temporal dynamics of coordinated online behavior"

- Coordination measured on a continuous scale (not binary)
- Retweet-similarity networks with iterative filtering
- Identifies archetypes of coordination patterns and their temporal stability

## 5. Vector Embeddings Strategy

### Privacy-Safe Embedding Pipeline

```
┌──────────────┐    ┌──────────────┐    ┌──────────────┐    ┌──────────────┐
│  Raw text    │───▶│  Embedding   │───▶│  Add DP      │───▶│  Store       │
│  (in-flight) │    │  model       │    │  noise       │    │  noised vec  │
└──────────────┘    └──────────────┘    └──────────────┘    └──────────────┘
       │                                                           │
       ▼                                                           ▼
   DISCARDED                                              Cosine similarity
   (never stored)                                         for coordination
                                                          detection
```

### Similarity Thresholds

- **0.95+**: Near-exact duplicate (likely copy-paste coordination)
- **0.85-0.95**: High similarity (probable coordination or template use)
- **0.70-0.85**: Moderate similarity (possible narrative alignment)
- **< 0.70**: Unlikely coordination signal

### Vector Storage Options

| System                           | Strengths                                | Best for                         |
| -------------------------------- | ---------------------------------------- | -------------------------------- |
| pgvector                         | Integrates with PostgreSQL; familiar ops | Moderate scale, SQL ecosystem    |
| FAISS (IndexIVFFlat / IndexHNSW) | Fast ANN search; Meta-maintained         | Large-scale similarity search    |
| Milvus                           | Distributed; cloud-native                | High-scale production deployment |

## Sources

- [EDPB Guidelines 01/2025](https://www.edpb.europa.eu/our-work-tools/documents/public-consultations/2025/guidelines-012025-pseudonymisation_en)
- [Rocher et al. (Nature Communications, 2019)](https://www.nature.com/articles/s41467-019-10933-3)
- [Gadotti et al. — "Anonymization: The imperfect science" (Science Advances, 2024)](https://www.science.org/doi/10.1126/sciadv.adn7053)
- [FPF Curse of Dimensionality (year unconfirmed)](https://fpf.org/blog/the-curse-of-dimensionality-de-identification-challenges-in-the-sharing-of-highly-dimensional-datasets/)
- [NIST SP 800-226 (2025)](https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-226.pdf)
- [ENISA CTL Methodology (2025)](https://www.enisa.europa.eu/sites/default/files/2025-08/ENISA%20CTL%20Methodology_Updated%20August%202025.pdf)
- [Drolsbach & Prietl (ACM CSCW, 2024)](https://dl.acm.org/doi/10.1145/3637382)
- [Zhang et al. (EMNLP Findings, 2024)](https://aclanthology.org/2024.findings-emnlp.330/)
- [Maneriker et al. (EMNLP, 2024)](https://aclanthology.org/2024.emnlp-main.694.pdf)
- [Tardelli et al. (PNAS, 2024)](https://journals.sagepub.com/doi/10.1177/29768624251369784)
- [CMAG Metric DP (ACM TOPS, 2024)](https://dl.acm.org/doi/10.1145/3708321)
- [Morris et al. — "Text Embeddings Reveal (Almost) As Much As Text" (EMNLP, 2023)](https://aclanthology.org/2023.emnlp-main.765/)
- [KASPR GDPR Fine (EDPB, 2024)](https://www.edpb.europa.eu/news/news/2025/data-scraping-french-sa-fined-kaspr-eu200-000_en)
