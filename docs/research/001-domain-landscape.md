# 001 — Domain Landscape: Coordinated Inauthentic Behavior Detection

**Date**: 2026-05-17
**Status**: Active
**Tags**: `landscape`, `prior-art`, `tools`, `gap-analysis`

---

## Context

Survey of the current state of CIB (Coordinated Inauthentic Behavior) detection tooling, identifying gaps that the Dissipate project aims to fill.

## 1. Existing Tools and Their Status

### Active / Maintained

| Tool                             | Maintainer                | What it does                                                                                                           | Limitations                                                           |
| -------------------------------- | ------------------------- | ---------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| CooRTweet                        | Righetti & Balluff (2025) | R package for coordination analysis using any social media data source                                                 | Analysis only; no data collection                                     |
| CIB Mango Tree                   | cibmangotree.org          | Open-source library for detecting unsophisticated CIB                                                                  | Limited to unsophisticated campaigns                                  |
| Bot Sentinel v3.0                | Bot Sentinel              | AI-based detection, network analysis, narrative tracking                                                               | Single-platform (X); relaunching May 2026                             |
| Coordination Network Toolkit     | QUT Digital Observatory   | Python toolkit with 6 coordination detection methods (co-retweet, co-tweet, co-similarity, co-link, co-reply, co-post) | Analysis only; requires pre-collected data; primarily Twitter-focused |
| EU DisinfoLab CIB Detection Tree | EU DisinfoLab / veraAI    | 50-indicator framework across 4 branches (Coordination, Source, Impact, Authenticity)                                  | Manual assessment framework, not automated tooling                    |

### Defunct / Severely Diminished

| Tool                             | What happened                                                          | Year        |
| -------------------------------- | ---------------------------------------------------------------------- | ----------- |
| Stanford Internet Observatory    | Dismantled after political/legal attacks                               | 2024        |
| CrowdTangle                      | Killed by Meta; replacement (Meta Content Library) has ~1% of features | August 2024 |
| Botometer                        | Broken since Twitter API restrictions                                  | 2023        |
| NYU Ad Observer / Ad Observatory | Mothballed; Facebook disabled researcher accounts                      | 2021-2023   |

## 2. Identified Gap

### Key Finding

No actively maintained, open-source, cross-platform tool combines:

1. **Crowdsourced data collection** (browser extension, opt-in)
2. **ML-based coordination detection** (beyond rule-based thresholds)
3. **Cross-platform correlation** (unified schema across platforms)
4. **Self-learning / adaptive models** (not static rule sets)
5. **Privacy-preserving design** (GDPR/NIS2/ENISA compliant from the ground up)

This is the gap Dissipate targets.

## 3. Coordination Network Toolkit — Detailed Reference

**Repository**: [QUT-Digital-Observatory/coordination-network-toolkit](https://github.com/QUT-Digital-Observatory/coordination-network-toolkit)
**Published**: Journal of Computational Social Science (Graham, Hames & Alpert, 2024)
**DOI**: 10.25912/RDF_1632782596538

### Six Detection Methods

1. **Co-retweet**: Same post reposted within time window
2. **Co-tweet**: Identical message text posted by multiple accounts
3. **Co-similarity**: Similar text using Jaccard similarity metrics
4. **Co-link**: Multiple accounts sharing same URLs
5. **Co-reply**: Accounts replying to identical posts
6. **Co-post**: Any message type within shared timeframe

### Architecture

- Python 3.6+, pip installable
- CLI (`compute_networks`) and Python library
- Input: Twitter JSON (V1.1/V2) or standardized CSV
- Output: GraphML (Gephi-compatible) and NetworkX graphs
- SQLite for intermediate storage
- URL resolution at 25 URLs/second rate limit

### Relevance to Dissipate

- Detection algorithms are proven and could be adapted or referenced
- CSV input schema provides a baseline for platform-agnostic data contracts
- Does NOT solve data collection — Dissipate's core differentiator
- Does NOT do real-time analysis, cross-platform correlation, or ML classification

## Sources

- [CooRTweet GitHub](https://github.com/nicolarighetti/CooRTweet)
- [CIB Mango Tree](https://cibmangotree.org/)
- [Bot Sentinel](https://botsentinel.com/)
- [Coordination Network Toolkit](https://github.com/QUT-Digital-Observatory/coordination-network-toolkit)
- [EU DisinfoLab CIB Detection Tree](https://www.disinfo.eu/publications/coordinated-inauthentic-behaviour-detection-tree/)
- [RAND Disinformation Tools Database](https://www.rand.org/research/projects/truth-decay/fighting-disinformation/search.html)
- [Stanford SIO Update](https://cyber.fsi.stanford.edu/io/news/update-stanford-internet-observatory-sio)
- [Meta Kills CrowdTangle](https://techcrunch.com/2024/08/15/meta-shut-down-crowdtangle-a-tool-for-tracking-disinformation-heres-how-its-replacement-compares/)
- [Ad Observer](https://adobserver.org/)
