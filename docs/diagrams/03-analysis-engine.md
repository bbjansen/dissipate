# Analysis Engine & Detection Layers

This document diagrams the four-layer analysis pipeline that transforms pseudonymized observations into campaign intelligence, the campaign lifecycle state machine, the cybernetic feedback loop, and the adversarial defense system that protects data integrity.

---

## Four-Layer Analysis Engine

Each pseudonymized observation is processed through four successive analysis layers. Layers 1 and 2.5 run near-real-time; Layers 2 and 3 run as periodic batch jobs. Layer 4 consolidates all signals into Campaign objects for analyst consumption.

```mermaid
flowchart TD
    %% Layer 1 consumes from `ingest.valid` (NOT `analysis.ready`)
    %% Reason: temporal co-action detection requires seeing all submissions,
    %% including duplicate post reports from multiple collectors
    IN(["Pseudonymized Observation
(from ingest.valid —
must see ALL submissions)"])

    subgraph L1["Layer 1 — Statistical (Near-Real-Time)"]
        L1A[Temporal co-action]
        L1B[Burst detection]
        L1C[Co-tweet / co-link / co-reply]
        L1D[Account age clustering]
        L1OUT([Suspicion flags])
    end

    subgraph L2["Layer 2 — Graph Analysis (Batch)"]
        L2A[Leiden community detection]
        L2B[Density-aware walks]
        L2C[Cascade position analysis]
        L2D[Cross-platform identity clustering]
        L2OUT([Coordination clusters])
    end

    subgraph L25["Layer 2.5 — Causal Analysis (CCM)"]
        L25A[Convergent Cross Mapping]
        L25B{Genuine coordination\nor organic virality?}
        L25OUT([Confidence adjustment])
    end

    subgraph L3["Layer 3 — ML Classification (Batch)"]
        L3A[Account bot scoring]
        L3B[Content clustering]
        L3C[Media fingerprint coordination]
        L3D[Narrative clustering]
        L3E[LLM enrichment]
        L3OUT([Scored entities])
    end

    subgraph L4["Layer 4 — Campaign Consolidation"]
        L4A[Roll clusters + edges\n+ scored accounts]
        L4B[Narrative arc synthesis]
        L4C[Evidence chain assembly]
        L4OUT([Campaign object])
    end

    OUT([Campaign: confidence score\nmember accounts · narrative arc\nevidence chains])

    IN --> L1A & L1B & L1C & L1D
    L1A & L1B & L1C & L1D --> L1OUT

    L1OUT --> L2A & L2B & L2C & L2D
    L2A & L2B & L2C & L2D --> L2OUT

    L2OUT --> L25A --> L25B
    L25B -->|causal coupling confirmed| L25OUT
    L25B -->|correlation only| L25OUT

    L25OUT --> L3A & L3B & L3C & L3D & L3E
    L3A & L3B & L3C & L3D & L3E --> L3OUT

    L3OUT --> L4A --> L4B --> L4C --> L4OUT --> OUT
```

---

## Campaign Lifecycle State Machine

A campaign moves from initial machine detection through analyst review to a terminal state. The supersession transition handles merges where new evidence links two previously separate campaigns into one. All state transitions are recorded as immutable events in the event log.

```mermaid
stateDiagram-v2
    [*] --> detected : analysis engine creates campaign

    detected --> under_review : analyst opens investigation
    detected --> archived : confidence below threshold

    under_review --> confirmed : analyst confirmed
    under_review --> disputed : counter-evidence found

    confirmed --> superseded : new evidence merges campaign
    disputed --> superseded : new evidence merges campaign
    disputed --> retracted : false positive confirmed

    superseded --> archived : investigation complete
    retracted --> archived : investigation complete
    confirmed --> archived : investigation complete

    note right of superseded
        Supersession chain:
        supersedes_id links to
        predecessor campaign
    end note
```

---

## Cybernetic Feedback Loop

The system continuously monitors its own performance and the behavior of the adversary. When model accuracy degrades, the system diagnoses the cause before adapting — distinguishing an adversary tactic shift from a platform change or a real-world organic event. All adaptation outputs are written as events to the immutable event log, ensuring full auditability of every model and threshold change.

```mermaid
flowchart TD
    SENSE["SENSE\nExtension observations\nCommunity reports\nModel performance metrics\nSelector validation results"]

    ANALYZE["ANALYZE\nDetect coordination patterns\nMeasure model performance drift\nMonitor coverage gaps"]

    DIAGNOSE["DIAGNOSE\nAdversary tactic shift?\nPlatform DOM/API change?\nOrganic behavioral shift?\nData quality degradation?\nModel staleness?"]

    ADAPT["ADAPT\nRetrain models\nAdjust detection thresholds\nUpdate detection rules\nPush selector configs to extensions\nPush updated model weights"]

    PROTECT["PROTECT\nFLTrust: cosine similarity\nvs ground truth dataset\nFLDetector: historical\nconsistency scoring\nSybil behavioral fingerprinting\nMemory poisoning defense\nFedRecover rollback capability"]

    LOG[("Immutable Event Log\nAll outputs recorded\nas append-only events")]

    SENSE --> ANALYZE --> DIAGNOSE --> ADAPT --> PROTECT
    PROTECT --> SENSE

    ADAPT --> LOG
    PROTECT --> LOG
    ANALYZE --> LOG
```

---

## Adversarial Defense Layers

Every incoming observation passes through five sequential defense layers before being trusted. The layered design means no single bypass defeats the system: an attacker who evades schema validation still faces cross-validation, trust scoring, poisoning detection, and rollback recovery. The final trust weight is applied to the observation before it enters the analysis pipeline.

```mermaid
flowchart LR
    IN([Incoming observation])

    subgraph D1["Layer 1 — Input Validation"]
        V1A[Schema validation]
        V1B[Rate limit check]
        V1C[Submission pattern\nanomaly detection]
    end

    subgraph D2["Layer 2 — Cross-Validation"]
        V2A[Multiple collectors\nsubmit same post]
        V2B[Compare field values\nacross submissions]
    end

    subgraph D3["Layer 3 — FLTrust Scoring"]
        V3A[Cosine similarity vs\nground truth dataset]
        V3B[Update collector\ntrust score]
    end

    subgraph D4["Layer 4 — Poisoning Detection"]
        V4A[FLDetector: historical\nconsistency check]
        V4B[Sybil behavioral\nfingerprinting]
    end

    subgraph D5["Layer 5 — Recovery"]
        V5A[FedRecover rollback\nof model weights]
        V5B[Retroactive data\nremoval]
    end

    OUT([Trusted observation\nwith trust weight applied])

    IN --> V1A & V1B & V1C
    V1A & V1B & V1C --> V2A --> V2B
    V2B --> V3A --> V3B
    V3B --> V4A & V4B
    V4A & V4B --> V5A & V5B
    V5A & V5B --> OUT
```

---

## Campaign State Machine

The campaign lifecycle runs from initial machine-generated `candidate` through analyst and Guardian review to one of two terminal states (`retracted` or `archived`). All transitions are recorded as immutable events in the event log.

Key governance rules embedded in this diagram:

- The `detected → confirmed` transition requires a Guardian quorum of 3 (confidence < 0.9) or 5 (confidence ≥ 0.9). Quorum is independent — recused Guardians are excluded. Bridging-weighted consensus must reach 0.66 with panel diversity entropy > 0.4.
- The `confirmed → retracted` reversal requires a higher quorum of 5 Guardians with the same diversity constraints.
- The `retracted → archived` terminal transition also requires 5 Guardians (or staff arbitration).
- The FedRecover rollback path resets a `confirmed` campaign to `detected` when a model retraining validation failure invalidates the weights that produced the original detection.

```mermaid
stateDiagram-v2
    [*] --> candidate : Layer 4 Campaign Consolidation Worker\ncreates campaign object

    candidate --> detected : confidence ≥ 0.5\nOR Layer 1/2 threshold breach\n[automated]

    candidate --> archived : confidence < 0.3\nafter 7 days, no new signals\n[automated]

    detected --> confirmed : Guardian quorum vote — confirm\nconf < 0.9: 3 Guardians required\nconf ≥ 0.9: 5 Guardians required\nweighted_vote ≥ 0.66\npanel diversity entropy > 0.4

    detected --> retracted : Guardian quorum vote — retract\n3 Guardians required\nweighted_vote ≥ 0.66

    detected --> disputed : analyst or Guardian\nsubmits counter-evidence

    confirmed --> disputed : analyst or Guardian\nsubmits counter-evidence\npost-confirmation

    confirmed --> retracted : Guardian quorum vote — retract confirmed\n5 Guardians required\nweighted_vote ≥ 0.66\npanel diversity entropy > 0.4

    confirmed --> archived : analyst closes investigation\n[analyst — single action]

    confirmed --> detected : FedRecover rollback\nmodel weights invalidated\nby retraining validation failure\n[automated — Retraining Pipeline]

    disputed --> confirmed : Guardian quorum resolves dispute\nin favor of confirmation\n(same quorum rules as detected→confirmed)

    disputed --> retracted : Guardian quorum resolves dispute\nas false positive\n3 Guardians required\nweighted_vote ≥ 0.66

    retracted --> archived : retraction confirmed\ntombstone recorded\n5 Guardians required\n(or staff arbitration)

    note right of candidate
        Machine-generated only.
        Not visible to analysts.
        Awaits confidence threshold
        or auto-archive timeout.
    end note

    note right of detected
        Analyst handoff point.
        Campaign enters analyst
        review queue.
        Guardian quorum enforced
        on all exits.
    end note

    note right of confirmed
        Permalink generated.
        Added to ground truth corpus.
        F1 monitoring active.
        FedRecover rollback path
        resets to detected if model
        weights are invalidated.
    end note

    note right of retracted
        Records removed from
        ground truth corpus.
        Permalink tombstoned
        (HTTP 200 tombstone response —
        not 404 — to preserve citations).
        GDPR deletion cascade
        evaluated.
    end note

    note right of archived
        Terminal state.
        All evidence preserved
        in immutable event log.
        Irreversible without
        staff action.
    end note
```
