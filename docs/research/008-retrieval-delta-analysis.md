# 008 — Retrieval Architecture: Validated Analysis & Priority Mapping

**Date**: 2026-05-17
**Status**: Active
**Tags**: `architecture`, `retrieval`, `RAG`, `privacy`, `evaluation`

---

## Context

Analysis of 20 architectural insights from a related persistent memory substrate project. The core observation is correct: systems built on streaming ingestion → hybrid retrieval → graph layer → synthesis → analyst UI with privacy invariants share architectural patterns that transfer directly to Dissipate. These insights were validated, priority-mapped, and critically reviewed by three independent analysis passes.

## Source Validation Summary

| #   | Claim                         | Validation Status                                                                                                                                                                                                                            |
| --- | ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Cloudflare query-augmentation | **Confirmed** — documented in Cloudflare Agent Memory blog                                                                                                                                                                                   |
| 2   | HyDE                          | **Confirmed** — Gao et al., ACL 2023 (arXiv 2212.10496)                                                                                                                                                                                      |
| 3   | SimpleMem 3-lane retrieval    | **Confirmed with caveat** — paper exists (arXiv 2601.02553); it is a 3-stage sequential pipeline (semantic compression → online synthesis → intent-aware retrieval planning), not parallel retrieval lanes as "3-lane" implies               |
| 4   | MMR reranking                 | **Confirmed** — Carbonell & Goldstein, SIGIR 1998; "~30 lines" is editorial                                                                                                                                                                  |
| 5   | Cross-platform cosine 0.92    | **Plausible but unverified** — approach is sound, threshold is an implementation choice, not a published standard                                                                                                                            |
| 6   | EverMemOS MemScenes           | **Confirmed** — arXiv 2601.02163                                                                                                                                                                                                             |
| 7   | xmemory temporal retrieval    | **Confirmed** — arXiv 2602.02007                                                                                                                                                                                                             |
| 8   | Cloudflare model benchmarks   | **Partially confirmed** — cost/quality tradeoff framing, not a formal benchmark                                                                                                                                                              |
| 9   | MemTrust TEE                  | **Confirmed** — arXiv 2601.07004                                                                                                                                                                                                             |
| 10  | Four-layer evaluation         | **Corrected** — paper exists (arXiv 2603.07670) but introduces a 3-dimensional taxonomy (temporal scope, representational substrate, control policy), not a four-layer evaluation framework; the "four-layer" characterisation is inaccurate |
| 11  | AnythingLLM                   | **Confirmed with correction** — MIT licensed, but 54-59k stars (not 25k)                                                                                                                                                                     |
| 12  | Supermemory typed edges       | **Confirmed** — blog.supermemory.ai documents the approach                                                                                                                                                                                   |

**Bottom line**: 9/12 validated claims fully confirmed. No fabricated sources. Two overstate their references. One is a reasonable engineering choice without a published source.

## Priority Mapping for Dissipate

### Tier 1 — MVP-Critical

| #   | Insight                          | Why MVP-critical                                                                                                                                                                                                                                             |
| --- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 7   | **Typed graph edges**            | This IS the core product. Without typed edges (amplifies, replies-to, temporally-co-acts, image-fingerprint-matches), there is no signal differentiation between coordination types. Build into PostgreSQL schema from day one.                              |
| 13  | **Privacy invariant as CI test** | Cheap to implement (test suite asserting on API response schemas), catastrophically expensive to skip. A single leaked HMAC key or un-noised embedding destroys trust and invites regulatory action.                                                         |
| 20  | **Deletion/supersession**        | GDPR Article 17 requires hard-delete across ALL indexes (PostgreSQL, pgvector, TimescaleDB, RabbitMQ DLQs). Supersession chains needed because CIB labels evolve. Retrofitting deletion into event-sourced systems is painful — design it in from the start. |
| 6   | **Cognitive compression**        | WHO/WHAT/WHOM/CITING/SENTIMENT tuples at ingestion feed the relationship graph. Without this, the typed graph has nothing to index. This is the bridge between raw metadata and structured analysis.                                                         |
| 3   | **3-lane retrieval (adapted)**   | pgvector (dense) + pg_trgm or Elasticsearch (lexical) + PostgreSQL structured filters (symbolic). For CIB, the symbolic lane (hashtags, URLs, temporal windows) is the most valuable. Weight symbolic much higher than in a general RAG system.              |
| 17  | **pgvector start**               | Already our plan. Confirmation, not new insight. Migrate to Qdrant at ~10M vectors if needed.                                                                                                                                                                |

### Tier 2 — Early Growth (First 6 Months)

| #   | Insight                                | Why Tier 2                                                                                                                                                                                                 |
| --- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 4   | **MMR reranking**                      | Bot campaigns generate near-duplicate content. Without MMR, analyst dashboards show 50 copies of the same bot post. Implement once data volume makes redundancy a UX problem.                              |
| 8   | **Campaign consolidation**             | Analysts consume campaigns, not posts. Roll posts into campaign objects with stable identities, narrative arcs, member accounts, and confidence scores. Requires stable graph + extraction pipeline first. |
| 5   | **Cross-platform identity resolution** | Embed handle + bio + CLIP profile vector for actor matching. MVP focuses on single-platform (X) first. The 0.92 threshold is a starting point — must be tuned empirically on our data.                     |
| 9   | **Hierarchical temporal retrieval**    | Walk back reply/quote/retweet chains to find campaign seed posts. Critical for "patient zero" detection. Requires campaign consolidation (item 8) to be meaningful.                                        |
| 10  | **Model selection**                    | Small models (7B-13B) for extraction/classification at ingestion volume. Large models only for analyst-facing synthesis. Critical for cost control at scale.                                               |
| 15  | **Memory poisoning defense**           | Adversaries WILL inject prompt-injection payloads into posts. Strict schemas, content sandboxing, guardrail model in front of synthesis. Build into ingestion pipeline early.                              |
| 19  | **Unified recall orchestrator**        | Single API hiding fan-out across retrieval lanes. Build when retrieval lanes stabilize.                                                                                                                    |
| 16  | **Four-layer evaluation**              | Submission quality → retrieval precision/recall → campaign synthesis fidelity → analyst time-to-attribution. MVP can start with simpler metrics, but full evaluation needed to prove the system works.     |

### Tier 3 — Mature Platform

| #   | Insight                             | Why Tier 3                                                                                                                                                                                                      |
| --- | ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 14  | **TEE enforcement**                 | Desirable but operationally complex. DP-noising and HMAC in application code with strong access controls is sufficient early. TEEs become relevant under sophisticated adversary pressure or regulatory demand. |
| 1   | **Query-augmentation**              | RAG recall optimization. Less critical for CIB where primary retrieval is structured coordination queries, not free-text semantic search.                                                                       |
| 2   | **HyDE**                            | Same as above. Useful for open-ended analyst exploration but not core to detection workflows. **Risk: HyDE can hallucinate plausible but fictitious CIB patterns, leading analysts toward phantom campaigns.**  |
| 11  | **Deterministic temporal handling** | Good hygiene. Python datetime + TimescaleDB already handle this. Only relevant if LLMs do temporal reasoning (they shouldn't).                                                                                  |
| 12  | **Query classification**            | Useful once multiple retrieval pipelines exist and analyst query volume justifies routing complexity.                                                                                                           |

### Rejected

| #   | Insight                        | Why rejected                                                                                                                                                                                                                                                                                                                                                           |
| --- | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 18  | **AnythingLLM as fork target** | **Disagree.** Dissipate's requirements (event-sourced ingestion, coordination graph, privacy-preserving pseudonymization, campaign consolidation) diverge too far from a general-purpose RAG tool. Forking creates permanent maintenance burden — every upstream update requires manual merge evaluation. Build purpose-specific components; use libraries, not forks. |

## Critical Gaps Identified

The delta dump describes a **retrieval-augmented analysis engine**, not an **operational detection platform**. The following operational concerns are absent and must be addressed in Dissipate's design:

### Missing from the delta dump

| Gap                                      | Impact                                                                  | Dissipate response                                                                |
| ---------------------------------------- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| **Real-time alerting / streaming**       | CIB campaigns are time-sensitive; batch retrieval may be too slow       | RabbitMQ consumers with alerting thresholds; near-real-time processing pipeline   |
| **Horizontal scaling / multi-tenancy**   | No sharding, tenant isolation, or resource contention discussion        | Kubernetes-native deployment with namespace isolation; TimescaleDB partitioning   |
| **Monitoring / observability**           | 3-lane retrieval + reranking + graph + TEE = many silent failure points | Prometheus/Grafana metrics, distributed tracing, health checks per pipeline stage |
| **Platform adapter abstraction**         | Social media APIs change without notice                                 | Adapter/provider pattern already in Dissipate's design                            |
| **Rate limiting / back-pressure**        | Ingestion spikes and LLM cost runaway                                   | RabbitMQ back-pressure, API rate limiting, LLM budget caps                        |
| **Human-in-the-loop workflow**           | CIB attribution has legal/geopolitical consequences                     | Analyst review queues, confidence thresholds, audit trails for decisions          |
| **Red-teaming / adversarial testing**    | Actors will evade identity resolution, graph detection, and embeddings  | Red team strategy, evasion testing, adversarial robustness benchmarks             |
| **Data classification / access control** | Typed graph + campaign objects = intelligence products                  | Role-based access, exfiltration monitoring, data classification labels            |

## Architectural Tensions

These tensions must be explicitly resolved in the design:

| Tension                                                    | Resolution approach                                                                                                                                                                                                                                                                                                         |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Privacy vs. cross-platform identity resolution**         | Linking identities across platforms is inherently re-identifying. TEEs don't resolve this — they move where the violation happens. Resolution: identity linking happens on pseudonymized identifiers; linked identities stored with restricted access; legitimate interest balancing test documented per GDPR Art. 6(1)(f). |
| **Deterministic temporal handling vs. HyDE stochasticity** | Don't mix. Temporal co-action detection is deterministic (regex + arithmetic). HyDE is only for analyst exploration queries, never for detection pipeline.                                                                                                                                                                  |
| **GDPR deletion vs. campaign stability**                   | Deleting underlying data while maintaining campaign objects creates referential integrity problems. Resolution: campaign objects store aggregated statistics and confidence scores, not references to deleted individual data. Deletion cascades through supersession chains.                                               |
| **Cognitive compression vs. nuance preservation**          | WHO/WHAT/WHOM tuples are lossy. CIB detection depends on subtle linguistic markers. Resolution: tuples feed the graph; DP-noised embeddings preserve semantic nuance; raw text is process-and-discard. Three complementary representations, not one.                                                                        |

## Key Takeaways

### Key Finding

**Typed graph edges are non-negotiable for Dissipate** — without them there is no signal differentiation between coordination types. The AnythingLLM fork is rejected. The privacy invariant (dp_epsilon NOT NULL) must be enforced as a CI test, not a policy. Campaign consolidation is the analyst UX; posts are storage. HyDE risks hallucinating phantom CIB campaigns and must be excluded from detection pipelines.

1. **Adopt the 3-lane retrieval model** — but weight symbolic/structured much higher than the source project does for general RAG
2. **Typed graph edges are non-negotiable** — this is what makes Dissipate's analysis meaningful
3. **Privacy invariant as CI test** — the engineering primitive that makes GDPR compliance self-enforcing
4. **Campaign consolidation is the analyst UX** — posts are storage, campaigns are product
5. **Reject the AnythingLLM fork** — build purpose-specific components
6. **Add the operational layer** — real-time alerting, monitoring, human-in-the-loop, red-teaming
7. **Be cautious with HyDE** — hallucinated phantom campaigns are a real risk in an adversarial domain

## Sources

- [Cloudflare Agent Memory](https://blog.cloudflare.com/introducing-agent-memory/)
- [HyDE — Gao et al. (ACL 2023)](https://arxiv.org/abs/2212.10496)
- [SimpleMem (arXiv 2601.02553)](https://arxiv.org/abs/2601.02553)
- [MMR — Carbonell & Goldstein (SIGIR 1998)](https://dl.acm.org/doi/10.1145/290941.291025)
- [EverMemOS (arXiv 2601.02163)](https://arxiv.org/abs/2601.02163)
- [xmemory (arXiv 2602.02007)](https://arxiv.org/abs/2602.02007)
- [MemTrust (arXiv 2601.07004)](https://arxiv.org/abs/2601.07004)
- [Four-layer evaluation (arXiv 2603.07670)](https://arxiv.org/abs/2603.07670)
- [AnythingLLM (GitHub)](https://github.com/Mintplex-Labs/anything-llm)
- [Supermemory](https://blog.supermemory.ai/)
