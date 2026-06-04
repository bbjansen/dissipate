# ADR-014: Data Retention Periods and Legal Basis

**Date**: 2026-05-17
**Status**: Accepted
**Deciders**: Dissipate Core Team
**Category**: Legal/Compliance

## Context

GDPR Art. 5(1)(e) requires that personal data be kept "no longer than is necessary for the purposes for which the personal data are processed" (the storage limitation principle). This principle must be operationalized into specific, documented retention periods tied to the processing purpose and legally enforced — not merely stated as policy.

Different data types in Dissipate have different retention requirements driven by:

- **Detection value**: Coordination patterns require temporal context. A 12-month lookback is the minimum to detect annual influence campaigns that repeat during election cycles.
- **Legal obligations**: GDPR accountability (Art. 5(2)) requires retention of compliance evidence. Audit logs must be retained long enough to demonstrate compliance if challenged by a supervisory authority.
- **Public interest research**: Confirmed CIB campaigns are historical records that inform future research, policy, and counter-disinformation strategy. Art. 89 research exemptions justify longer retention for confirmed campaign objects.
- **User expectations**: Extension users contributing data expect that their pseudonymized observations will not be held indefinitely; time-bounded retention supports trust.
- **Operational requirements**: Deduplication windows, validation passes, and key rotation procedures each require specific minimum retention periods for technical correctness.

Retention periods must be technically enforced, not merely documented. A retention policy that is not automated is not a retention policy under GDPR — it is a statement of intent that courts and supervisory authorities will not credit as a compliance measure.

The retention framework must also account for GDPR Art. 17 (right to erasure) and the soft-delete / hard-delete flow defined in design spec Section 6.9. Art. 17 requests may require deletion before the standard retention period expires; the deletion flow must be capable of responding within the Art. 12(3) one-month window.

## Decision

The following retention periods are adopted for all Tier 2/3 server-side data stores. Tier 1 local extension data is separately configurable by the user and is addressed at the end of this section.

### Server-Side Retention Schedule

| Data type                                 | Retention period                          | Legal basis                                                                                                                                                                                        | Enforcement mechanism                                                                                                             |
| ----------------------------------------- | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `events.raw_payload`                      | 72 hours after ingestion                  | Data minimization (Art. 5(1)(c)); raw payload needed only for deduplication and validation window                                                                                                  | TimescaleDB chunk deletion policy; `raw_payload` NULLed after 72h, event metadata retained                                        |
| Individual observations (pseudonymized)   | 12 months from collection date            | Legitimate interest (Art. 6(1)(f)); coordination patterns require temporal context; annual election campaigns require 12-month lookback                                                            | TimescaleDB retention policy on `observations` hypertable (7-day chunks, drop after 52 weeks)                                     |
| Account scores                            | 12 months from last score update          | Same as observations; scores are derived from observations and have same retention justification                                                                                                   | Scheduled deletion job; `accounts` rows deleted when `last_updated_at` < 12 months ago and `observation_count = 0`                |
| Coordination graph edges                  | 12 months from edge creation              | Same as observations; edges are derived from observed interactions within the observation retention window                                                                                         | TimescaleDB retention policy or scheduled deletion on `edges` table; edge `created_at` used as reference                          |
| DP-noised embeddings                      | 12 months from creation                   | Same as observations; embeddings are derived from observations and are meaningless without the observation context                                                                                 | Cascaded deletion with observations; `embeddings` rows deleted when parent `observation_id` is deleted                            |
| Campaign objects                          | 36 months from last confirmation          | Public interest research exemption (Art. 89); confirmed campaigns are historical records of coordinated inauthentic behavior that inform future research, platform policy, and regulatory analysis | Scheduled review at 36 months; supersession chain preserved; individual observation references removed at 12-month mark per above |
| Audit logs (GDPR compliance)              | 36 months                                 | Legal obligation (Art. 5(2) accountability principle); logs must be available to defend compliance if challenged by supervisory authority                                                          | Write-protected audit log table; no application-layer deletion; infrastructure-level backup with 36-month retention               |
| HMAC keys (for pseudonymization rotation) | Until superseded + 30 days                | Key management; old key retained only long enough to verify re-pseudonymization of any observations that may reference the old pseudonym                                                           | Key management service with automatic expiry; old keys marked as retired, not deleted immediately                                 |
| Collector trust scores                    | 12 months from last contribution          | Same as observations; trust scores are derived from collector contributions                                                                                                                        | Deleted with associated collector record when last contribution exceeds 12 months                                                 |
| Redis cached scores                       | 1 hour (score cache) / 24 hours (session) | Operational TTL; not personal data retention in the GDPR sense, but documented for completeness                                                                                                    | Native Redis TTL on each key type (design spec Section 6.8)                                                                       |

### Rationale for 12-Month Individual Observation Retention

Twelve months is the minimum retention period necessary to detect annually recurring influence campaigns, particularly those tied to election cycles. Influence operations targeting elections typically begin six to nine months before the vote and escalate in the weeks immediately preceding it. Detecting whether a current account or narrative cluster was also active in a previous election cycle requires at least 12 months of lookback.

Twelve months is a bounded and proportionate period: it is the shortest retention that satisfies the detection purpose for annual campaigns. It is shorter than the 5-year retention that some academic social media datasets use, reflecting Dissipate's data minimization obligation.

### Rationale for 36-Month Campaign Object Retention

Campaign objects (design spec Section 7.5) are confirmed records of coordinated inauthentic behavior. They constitute public-interest research data under GDPR Art. 89. The 36-month retention enables:

- Publication of academic research based on campaign data (peer review and publication timelines typically run 12–24 months after initial detection).
- Cross-campaign analysis identifying recurring actors or narrative patterns across multiple election cycles.
- Platform accountability and regulatory reporting (platform DSA transparency reports reference campaign data over multiple years).
- Historical baseline for training future detection models.

At the 12-month mark, individual observation references within campaign objects are deleted per the observation retention schedule. The campaign object retains aggregate statistics (counts, confidence scores, temporal extent, narrative summaries, coordination characteristics) but no individual pseudonymized identifiers. This supersession design (design spec Section 6.9, step 4) preserves analytical value while minimizing personal data retention.

### Rationale for 72-Hour `raw_payload` Retention

The `raw_payload` field in the `events` table is the raw observation submission from the extension. It is retained for 72 hours to enable:

- Deduplication validation (multiple collectors may submit the same observation; deduplication runs within a 24-hour window).
- Replay of failed processing jobs (DLQ retry window is configured with exponential backoff over 24–48 hours).

After 72 hours, `raw_payload` is NULLed in-place, retaining the event metadata (event_id, received_at, collector_id, platform, payload_hash, collector_overlap) for audit purposes. The metadata without the payload is not personal data for the third-party data subject; it may retain a reference to the `collector_id` (a pseudonymized user identifier) but does not contain the observation content.

### Technical Enforcement

Retention enforcement must be automated and auditable:

1. **TimescaleDB retention policies**: Applied to all hypertables (`events`, `observations`). Retention policies drop entire chunks after the retention period, which is both efficient and verifiable. Chunk deletion is logged in the TimescaleDB job execution log.
2. **Scheduled deletion jobs**: For non-hypertable data (`accounts`, `edges`, `embeddings`, `campaigns` when expired). Jobs run nightly and log deletion counts to the audit log.
3. **DSAR and Art. 17 erasure**: The soft-delete / hard-delete flow (design spec Section 6.9) must be capable of completing hard deletion within 30 days of an Art. 17 request. The soft-delete flag prevents data from being served to users while awaiting hard deletion. Regulatory holds (pending legal proceedings) pause hard deletion at the soft-delete stage.
4. **Extension local storage pruning**: Implemented in the extension's SQLite worker; automatic pruning triggered when approaching the configurable limit (design spec Section 5.5).

### Tier 1 Local Extension Retention (User-Controlled)

For Tier 1 (local-only) data stored in the extension's SQLite/OPFS database:

| Setting                   | Retention period                                                     |
| ------------------------- | -------------------------------------------------------------------- |
| User-configurable options | 7, 14, 30, 60, or 90 days                                            |
| Default                   | 30 days                                                              |
| Automatic pruning         | Oldest observations deleted when approaching the 500MB storage limit |

The user controls their own device data. Dissipate has no role as controller for Tier 1 data (see ADR-013). The configurable retention settings are a user-experience feature, not a GDPR compliance obligation on Dissipate's part. The privacy notice should nonetheless document these options clearly so users understand their control.

### HMAC Key Rotation and Retention

HMAC pseudonymization keys are held locally in the extension (Tier 1 and Tier 2/3). Keys are not transmitted to Dissipate servers. Key rotation policy:

- Rotation interval: 12 months (aligned with observation retention).
- When a key is rotated, the old key is retained for 30 days to enable re-pseudonymization verification — confirming that no observations indexed under the old pseudonym remain in the retention window. After 30 days, the old key is destroyed.
- The retention period for pseudonymized observations is tied to the key rotation cycle: 12 months of observations will have been pseudonymized with the same key. When the key is rotated, the next batch of observations will carry different pseudonyms. This limits the temporal scope of any potential re-identification attack.

## Consequences

### Positive

- Legally defensible: each retention period is tied to a documented purpose, and the legal basis (legitimate interest, legal obligation, Art. 89 research exemption) is stated explicitly.
- Technically enforced: TimescaleDB retention policies and scheduled deletion jobs make the retention schedule auditable and verifiable, not merely aspirational. This satisfies the Art. 5(2) accountability obligation.
- Reduces storage costs over time: automatic chunk deletion removes data that no longer has detection value.
- Reduces breach impact scope: the shorter the retention period, the smaller the dataset exposed in any potential breach. The 72-hour `raw_payload` expiry is particularly important because the raw payload may contain more personal data than the processed observation fields.
- The supersession design for campaign objects (retaining aggregate statistics after individual observations are deleted) preserves analytical continuity without extending individual-level personal data retention beyond 12 months.

### Negative

- The 12-month individual observation retention period may be insufficient for detecting multi-year influence operations. Persistent actors who operate continuously across multiple years will have their early-phase evidence deleted before the long-running campaign is confirmed. The campaign object (36-month retention) mitigates this partially, but only after a campaign has been detected and confirmed.
- For jurisdictions with longer election cycles (e.g., US presidential elections are 4 years apart; European Parliament elections are 5 years apart), 12-month lookback may miss cross-cycle actor recurrence. If future analysis confirms this is a material gap, a targeted retention extension for confirmed-campaign-linked accounts (under Art. 89) could be considered, but would require a separate LIA and legal review.
- The automated deletion infrastructure adds engineering complexity and operational risk. A misconfigured retention policy could delete data prematurely (irreversible) or fail to delete data (compliance risk). The deletion jobs must be monitored, alerted on failure, and audited regularly.
- Users who exercise their Art. 17 right to erasure before the standard 12-month period will have their data deleted on a faster schedule. If the deletion request affects data that is part of an active campaign investigation under a regulatory hold, the hold must be applied and the user notified of the reason for delay.

### Neutral

- Campaign objects at the 36-month mark retain aggregate statistics but no individual observation references. Analysts working with campaign data beyond 12 months work with summaries, not raw observations. This is the intended design: campaigns are the product, individual posts are storage (per design spec Section 7.5 commentary).
- The supersession chain in campaign objects (supersedes_id, superseded_by_id, merge_source_ids — design spec Section 7.5) preserves analytical continuity when campaigns merge or split, even when the underlying observations have been deleted. This allows longitudinal campaign tracking within the 36-month window.
- Key rotation aligned with retention means that each 12-month cohort of observations is pseudonymized under a different key. This limits the temporal scope of any re-identification attack and means that rotating a compromised key only affects the current 12-month cohort.
