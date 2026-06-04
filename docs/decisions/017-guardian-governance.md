# ADR-017: Guardian Governance & Dispute Integrity

**Date**: 2026-05-17
**Status**: Accepted
**Deciders**: Dissipate Core Team
**Category**: Technical

## Context

Guardians (contributors with a trust score of 0.8–1.0) hold campaign review authority: they can transition a campaign out of `detected` status by confirming it, retracting it, or escalating it to staff arbitration. This authority is the governance layer of the detection system — the human judgment backstop that validates or overturns algorithmic findings.

The data pipeline is defended against adversarial manipulation by FLTrust (Cao et al., NDSS 2021) and FLDetector (Zhang et al., KDD 2022). FLTrust assigns contributor data weights based on cosine similarity to a curated ground truth dataset, independent of any community mechanic. FLDetector tracks historical consistency of contributor submissions to identify and remove poisoned contributors. Both mechanisms operate on model updates and submission statistics — computed signals derived from the data itself. They are effective against data poisoning: an adversary who submits false or distorted observations will diverge from the ground truth and be down-weighted or ejected.

**What FLTrust and FLDetector do not protect against.** A coordinated group of real users who attain Guardian status through genuinely legitimate contribution history will have trust scores that are accurate: their historical submissions are correct, their consistency scores are high, and their cross-validation bonuses are earned. No statistical filter applied to submission history will flag them, because their submission history is clean. The attack vector is not the data pipeline — it is the governance layer. Once the group reaches Guardian status, they use their review authority to systematically suppress valid detections of campaigns they are sympathetic to (manufacturing false retractions), or manufacture false positives against adversarial targets (confirming weak detections). This is a social-engineering attack against the human review layer, not a data poisoning attack.

**What the attack looks like in practice.** A coordinated group earns Guardian status through sustained legitimate contribution over weeks or months. Once a sufficient fraction of the active Guardian pool is compromised, the group can: (1) staff quorum panels on targeted campaigns where all reviewers are sympathetic to the campaign's operators, reaching quorum without any dissenting voice; (2) coordinate timing so that a 3-Guardian confirmation or retraction completes before non-compromised Guardians are assigned to review; (3) abstain or recuse strategically on campaigns they do not want to influence, concentrating their review effort on high-value targets. The attack does not require a majority of Guardians — it requires only enough to reliably reach quorum on targeted campaigns before the broader pool engages.

**Why quorum alone is insufficient.** Requiring 3 or 5 Guardian votes before a transition is applied raises the cost of the attack — the group must compromise more Guardians — but does not eliminate it. A coordinated group of 5 who all vote identically achieves quorum without diversity. The Community Notes research, cited in ADR-008, demonstrated that bridging-score-weighted consensus is a stronger signal than raw vote counts: unanimous agreement from a panel whose members share the same platform affiliation, geographic region, or narrative cluster carries less evidential weight than a narrower agreement across diverse reviewers. The cross-partisan bridging score defined in section 11.4 of the design specification is the applicable diversity signal: it measures whether a Guardian's review history spans multiple platform communities, regions, and narrative clusters, or whether their engagement is concentrated within a single in-group.

**The cross-partisan bridging score as a diversity signal.** The bridging score is a continuous value already computed as part of each Guardian's trust score profile (see ADR-008). A Guardian who consistently reviews campaigns across platform communities has a high bridging score; a Guardian whose review history is concentrated within a single platform or narrative cluster has a low bridging score. Panel diversity is measured as normalized entropy across bridging-score dimensions (platform affiliation, geographic region, narrative cluster) for the members of the quorum panel. Low-diversity panels — those where all members share an in-group — are flagged, regardless of the unanimity of their decision.

## Decision

No single Guardian can change campaign state unilaterally. All transitions out of `detected` require a minimum quorum of independent Guardian reviews, as follows:

| Transition                                  | Minimum reviewers | Notes                                                        |
| ------------------------------------------- | ----------------- | ------------------------------------------------------------ |
| `detected` → `confirmed` (confidence < 0.9) | 3                 | Standard quorum                                              |
| `detected` → `retracted`                    | 3                 | Standard quorum                                              |
| `detected` → `confirmed` (confidence ≥ 0.9) | 5                 | High-stakes; broader consensus required                      |
| `confirmed` → `retracted`                   | 5                 | Reversal of a prior confirmation requires stronger consensus |
| `retracted` → `archived`                    | 5                 | Terminal state; irreversible without staff action            |

Quorum is calculated over independent reviews only. Recused Guardians do not count toward the minimum.

**Conflict-of-interest recusal.** A Guardian who submitted observations that contributed to a campaign's detection is automatically recused from reviewing that campaign. Recusal is enforced at query time via a `JOIN` between the reviewing Guardian's `collector_id` and the set of `collector_id` values attached to the campaign's contributing observations:

```sql
SELECT 1
FROM campaign_observations co
WHERE co.campaign_id = $campaign_id
  AND co.collector_id = $guardian_collector_id
LIMIT 1;
```

If this query returns a row, the Guardian is recused. Recusal status is recorded alongside every review action in the audit trail. Guardians are notified of recusal when they attempt to open a campaign for review; they are shown only the recusal notice and are not shown campaign content. Recused Guardians cannot waive recusal; it is enforced programmatically and recorded as an immutable event.

**Cross-partisan weighting of dispute votes.** Guardian review votes are weighted by the cross-partisan bridging score. The weighted vote for a panel is computed as:

```
weighted_vote = Σ (vote_i * bridging_score_i) / Σ bridging_score_i
```

A decision passes when `weighted_vote ≥ 0.66` and panel diversity exceeds a configurable threshold (default: `diversity_threshold = 0.4`). Panel diversity is measured as normalized entropy across platform affiliation, geographic region, and narrative cluster dimensions for the members of the quorum panel. A decision that achieves a raw vote majority but fails the diversity threshold — because all panel members share the same in-group — is not automatically applied. Instead, it is placed in the staff review queue with a homogeneity flag. Staff may apply, modify, or reject the decision after reviewing the panel composition and reasoning.

**Escalation to staff arbitration.** If a quorum panel of 5 Guardians reaches a 3/2 split decision and the diversity threshold is met (no homogeneity flag applies), the campaign is escalated to the staff arbitration queue. Staff arbitration decisions are authoritative and are recorded as immutable events in the append-only event log (see section 6.3 of the design specification). Staff cannot be recused from any campaign. Staff have access to the full review history, all Guardian reasoning notes, and the panel composition metadata. Staff arbitration decisions are non-recusable: once staff record a decision, it cannot be appealed through the Guardian review layer. Staff arbitration creates a legal record, as these decisions are the authoritative resolution of evidentiary disputes about specific campaigns.

**Audit trail schema.** Every Guardian review action is recorded as an append-only event with the following fields:

| Field                      | Description                                                      |
| -------------------------- | ---------------------------------------------------------------- |
| `event_id`                 | Unique event identifier                                          |
| `campaign_id`              | Campaign under review                                            |
| `guardian_pseudonym`       | Pseudonymous identifier; not the collector's real identity       |
| `decision`                 | `confirmed`, `retracted`, `abstained`, or `escalated`            |
| `confidence_annotation`    | Guardian-supplied confidence score (0.0–1.0)                     |
| `bridging_score_at_review` | Guardian's bridging score at the time of the decision            |
| `recusal_status`           | `active` or `recused`; recused records contain no decision field |
| `panel_diversity_score`    | Normalized entropy score for the full panel at vote close        |
| `timestamp`                | UTC timestamp of the decision                                    |

Audit records are never modified or deleted. Staff arbitration events use the same schema with `guardian_pseudonym = "staff:<staff_id_hash>"`. The audit trail is queryable by campaign for post-hoc review of panel composition and decision history, but individual Guardian pseudonyms are not disclosed to other Guardians during an active review.

## Consequences

### Positive

- Coordinated Guardian collusion cannot unilaterally decide campaign outcomes. Quorum requirements raise the minimum group size required for a successful attack; diversity enforcement means that a compromised group must infiltrate across platform communities and geographic regions, not merely accumulate numbers within a single in-group.
- Conflict-of-interest recusal prevents a Guardian from both contributing to a detection and ruling on its validity. This eliminates the simplest form of self-dealing and is enforced at the database query level, not through policy alone.
- Cross-partisan weighting mirrors the Community Notes principle that cross-partisan agreement is a stronger signal than partisan unanimity. Decisions that achieve weighting threshold from a diverse panel carry genuine evidential weight; homogeneous panel decisions are held for staff review rather than being silently accepted or rejected.
- The immutable audit trail creates a durable record of who reviewed each campaign, what their bridging score was at the time, and what the panel diversity score was. This record supports post-hoc forensic analysis if a governance attack is discovered after the fact.
- Staff arbitration resolves deadlock without allowing whichever side submits a third vote fastest to prevail. Escalation is deterministic: a 3/2 split with sufficient diversity always escalates; it never resolves by timing.

### Negative

- Quorum requirements slow review velocity. A campaign that would have been resolvable by a single experienced Guardian now requires 3–5 independent reviewers. On campaigns with low Guardian activity (small active pool, timezone concentration), reaching quorum may take hours or days.
- Conflict-of-interest recusal may leave insufficient non-recused Guardians for small campaigns. A campaign built primarily from observations submitted by a small number of active contributors will recuse most of the available Guardian pool. In this case, the campaign may be unable to reach quorum from the Guardian layer and must be escalated to staff. This is a correct outcome — staff review of a recusal-constrained campaign is appropriate — but it increases staff workload.
- The diversity threshold (`diversity_threshold = 0.4` by default) requires empirical calibration as the Guardian population grows. If the active Guardian pool is genuinely homogeneous (e.g., in early launch with a geographically concentrated contributor base), the threshold will trigger staff review on legitimately independent decisions. This is a false positive in the governance audit, not an error in the underlying decision. The threshold must be tuned against observed panel composition distributions.

### Neutral

- Staff arbitration decisions are immutable and create a legal record. Dissipate must ensure that staff who exercise arbitration authority are aware of the legal implications of their decisions, particularly in jurisdictions where campaign retraction or confirmation may have defamation or evidence-tampering implications. The audit trail's immutability means that a wrong staff decision cannot be quietly corrected — it must be superseded by a new staff event, and both the original decision and the correction are permanently visible in the log.
- The `diversity_threshold` parameter is system-configurable and subject to revision as the Guardian population grows and observed panel diversity distributions become available from production data.
- Guardians who are recused from a campaign receive no information about the campaign's content beyond the recusal notice. This is correct from a conflict-of-interest standpoint but may feel opaque to Guardians who are curious about campaigns they helped detect. UX design should explain recusal clearly so that it is understood as a feature of integrity, not a penalty.

## Implementation Status

**As of 2026-05-19:**

**Implemented:**

- Guardian voting and quorum mechanism is implemented. Campaign state transitions require minimum reviewer counts.
- Audit trail records Guardian review actions as append-only events.
- Staff arbitration path exists for escalated campaigns.
- Basic quorum thresholds (3 for standard, 5 for high-confidence) are enforced.

**Not implemented:**

- **Conflict-of-interest recusal is not enforced.** The ADR specifies automatic recusal when a Guardian's `collector_id` matches contributing observations for a campaign, enforced at query time via a SQL JOIN. This check does not exist in the implementation. A Guardian can review a campaign to which they contributed observations.
- **Variable quorum based on confidence is not implemented.** The ADR specifies different quorum sizes depending on the campaign's confidence score and the type of transition (confirmation vs. retraction vs. reversal). The implementation uses a fixed quorum for all transitions.
- **Cross-partisan bridging score weighting is not implemented.** The ADR specifies that Guardian votes are weighted by bridging score and that panel diversity must exceed a configurable threshold. The implementation counts votes equally without diversity weighting.
- **Several audit trail fields are missing.** The ADR specifies `confidence_annotation`, `bridging_score_at_review`, `recusal_status`, and `panel_diversity_score` fields in the audit schema. The implemented audit records contain a subset of these fields.
- **Homogeneity-flagged staff review queue is not implemented.** The ADR specifies that decisions from low-diversity panels are routed to staff review rather than being automatically applied. No diversity check occurs on panel composition.
