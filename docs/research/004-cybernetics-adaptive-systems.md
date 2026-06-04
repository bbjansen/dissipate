# 004 — Cybernetics, Adaptive Systems & Adversarial Robustness

**Date**: 2026-05-17
**Status**: Active
**Tags**: `cybernetics`, `reinforcement-learning`, `adversarial-ML`, `self-healing`, `trust`

---

## Context

Research on self-healing/adaptive ML systems, reinforcement learning for threat detection, adversarial robustness of crowdsourced data pipelines, and trust scoring for pseudonymous contributors.

## 1. Cybernetic Systems and Reinforcement Learning

### Key Finding

**Reason-aware adaptation outperforms reason-agnostic concept drift methods** (Rauba et al., NeurIPS 2024). Knowing _why_ a model degrades determines _what_ corrective action to take. The learning loop itself is an attack surface — adversaries can compromise the RL process, enlarging the attack surface (Huang, Huang & Zhu, 2022).

### Self-Healing ML

**Rauba, Seedat, Kacprzyk, van der Schaar (NeurIPS 2024)** — "Self-Healing Machine Learning"

- Formalizes self-healing ML as an optimization problem over adaptation actions
- Introduces H-LLM: an agentic system using LLMs to self-diagnose distributional shifts and propose corrective actions
- Key finding: **reason-aware adaptation outperforms reason-agnostic concept drift methods** — knowing _why_ a model degrades determines _what_ action to take
- Directly applicable: as adversaries change tactics, the system must diagnose the nature of the change, not just detect drift

### RL for Cyber Resilience

**Huang, Huang & Zhu (Annual Reviews in Control, 2022)** — "Reinforcement Learning for feedback-enabled cyber resilience"

- Control-theoretic feedback loops using RL for dynamic security reconfiguration
- Warning: **intelligent attackers can compromise the RL process itself**, enlarging the attack surface
- Implication for Dissipate: the learning loop itself must be adversarially robust

**Rookard & Khojandi (Computers & Security, 2024)** — "RRIoT: Recurrent reinforcement learning for cyber threat detection on IoT devices"

- Deep Deterministic Policy Gradient RL + LSTM in adversarial environments
- Demonstrates adaptive detection that evolves with changing threat patterns

### Adversarial Multi-Agent RL

**Standen, Kim & Szabo (ACM Computing Surveys, 2025)** — "Adversarial Machine Learning Attacks and Defences in Multi-Agent Reinforcement Learning"

- Comprehensive survey covering reward poisoning and observation manipulation
- Relevant: adversaries may try to manipulate the feedback loop through coordinated false reporting

### Cybernetic Control Loop for Dissipate

```
┌─────────┐    ┌─────────┐    ┌───────────┐    ┌─────────┐    ┌─────────┐
│  SENSE  │───▶│ ANALYZE │───▶│ DIAGNOSE  │───▶│  ADAPT  │───▶│ PROTECT │
│         │    │         │    │           │    │         │    │         │
│ Collect │    │ Detect  │    │ Why are   │    │ Retrain │    │ Defend  │
│ signals │    │ patterns│    │ patterns  │    │ models, │    │ the     │
│ from    │    │ + model │    │ changing? │    │ adjust  │    │ learning│
│ ext +   │    │ perf    │    │ (adversary│    │ thresh- │    │ loop    │
│ communi-│    │ drift   │    │ vs.       │    │ olds,   │    │ itself  │
│ ty      │    │         │    │ organic)  │    │ update  │    │         │
└─────────┘    └─────────┘    └───────────┘    └─────────┘    └─────────┘
     ▲                                                              │
     └──────────────────────────────────────────────────────────────┘
                          continuous feedback loop
```

## 2. Adversarial Robustness in Crowdsourced Data

### Key Finding

**FLTrust-style trust bootstrapping is robust against Byzantine attacks provided the number of malicious clients does not exceed the benign majority** (Cao et al., NDSS 2021). In practice this means the system is safe up to approximately 49% malicious clients; operating bounds in Dissipate's contributor population should stay well below this (target: &lt;30% malicious). A curated root dataset of known CIB campaigns validates contributor submissions. Post-attack recovery via FedRecover-style rollback is feasible without full retraining.

### Trust Bootstrapping

**Cao, Fang, Liu, Gong (NDSS 2021)** — "FLTrust: Byzantine-Robust Federated Learning via Trust Bootstrapping"

- Server maintains a small **trusted root dataset** to score client updates via trust scores
- Robust when malicious clients remain a minority (**benign majority required**; tolerates up to ~49% Byzantine clients in the worst case; operational target &lt;30%)
- Directly applicable: maintain a curated "ground truth" dataset of known CIB campaigns to validate contributor submissions against

### Malicious Contributor Detection

**Zhang, Cao, Jia, Gong (KDD 2022)** — "FLDetector: Defending Federated Learning Against Model Poisoning"

- Detects and removes poisoned contributors rather than just down-weighting
- Uses historical consistency of contributor updates to identify anomalies

### Post-Attack Recovery

**Cao et al. (IEEE S&P 2023)** — "FedRecover: Recovering from Poisoning Attacks Using Historical Information"

- Post-attack recovery using historical gradient information, avoiding full retraining
- Demonstrates recovery is feasible even after successful poisoning attacks

### Blockchain-Based Reputation

**WQCrowd (2023)**

- Three-tier worker quality evaluation: Identity, Worker Activity, and Reputation
- Smart contracts for fair contribution evaluation
- Applicable: transparent, tamper-resistant reputation tracking

**Bouchiha (PhD Thesis, Université de La Rochelle, 2024)** — "Advancing Blockchain-based Reputation Systems: Enhancing Effectiveness, Privacy Preservation, and Scalability"

- DARS: Decentralized Anonymous Reputation System — a Bouchiha contribution, presented at AINA 2024 (Springer). Privacy-preserving on-chain reputation for pseudonymous users.

### Adversarial Defense Strategy for Dissipate

```
Layer 1: Input validation
  └─ Schema validation, rate limiting, anomaly detection on submission patterns

Layer 2: Cross-validation
  └─ Same post seen by multiple independent collectors? Compare submissions
  └─ Disagreement triggers investigation, not automatic discard

Layer 3: Trust scoring
  └─ FLTrust-style bootstrapping against known ground truth
  └─ Historical consistency scoring (FLDetector approach)
  └─ Reputation-weighted aggregation

Layer 4: Poisoning detection
  └─ Statistical anomaly detection on contributor behavior
  └─ Sudden changes in submission patterns → flag for review
  └─ Sybil detection via behavioral fingerprinting of collectors

Layer 5: Recovery
  └─ FedRecover-style rollback capability
  └─ Audit trail for all data lineage
  └─ Ability to retroactively remove poisoned data and re-derive analysis
```

## Sources

- [Self-Healing ML (NeurIPS 2024)](https://proceedings.neurips.cc/paper_files/paper/2024/hash/4a86ec12e94ef1fe306362e7bdcd5894-Abstract-Conference.html)
- [RL for Cyber Resilience (Annual Reviews in Control, 2022)](https://www.sciencedirect.com/science/article/abs/pii/S1367578822000013)
- [RRIoT (Computers & Security, 2024)](https://www.sciencedirect.com/science/article/abs/pii/S0167404824000877)
- [Adversarial MARL (ACM Computing Surveys, 2025)](https://dl.acm.org/doi/10.1145/3708320)
- [FLTrust (NDSS 2021)](https://www.ndss-symposium.org/wp-content/uploads/ndss2021_6C-2_24434_paper.pdf)
- [FLDetector (KDD 2022)](https://dl.acm.org/doi/abs/10.1145/3534678)
- [FedRecover (IEEE S&P 2023)](https://www.researchgate.net/publication/350051277)
- [WQCrowd (2023)](https://www.sciencedirect.com/science/article/pii/S131915782300397X)
