# ADR-013: GDPR Data Controller Classification by Tier

**Date**: 2026-05-17
**Status**: Accepted
**Deciders**: Dissipate Core Team
**Category**: Legal/Compliance

## Context

GDPR distinguishes between:

- **Data controller** (Art. 4(7)): the natural or legal person who determines the purposes and means of processing personal data. Controllers bear the primary compliance burden: lawful basis, Art. 13/14 notices, data subject rights (Arts. 15–22), security obligations (Art. 32), breach notification (Arts. 33–34), and DPIA obligations (Art. 35).
- **Data processor** (Art. 4(8)): processes personal data on behalf of a controller. Processors are bound by Art. 28 (processor contracts) and Art. 32 (security), but do not independently determine processing purposes.
- **Joint controllers** (Art. 26): two or more controllers who jointly determine the purposes and means of processing. Joint controllers must enter a transparent arrangement defining their respective responsibilities.

Dissipate's three-tier model creates materially different data relationships at each tier. Incorrect classification leads to wrong compliance obligations and, in the worst case, unidentified gaps in accountability.

Additionally, GDPR distinguishes between personal data (any information relating to an identified or identifiable natural person) and data that has been effectively anonymized (outside GDPR scope). EDPB Guidelines 01/2025 confirm that pseudonymized data remains personal data as long as any party holds the re-identification means. EDPB Guidelines 01/2025 also note that data shared with a recipient lacking re-identification means may not be personal data for that recipient if re-identification risk is "non-existent or insignificant" — this is relevant to Tier 3 aggregated signals and to enterprise API consumers.

## Decision

Dissipate's data controller role is determined by tier and data type as follows:

### Tier 1 — Local-Only

**Role**: None (no GDPR controller or processor role for Dissipate)

In Tier 1, all collection, processing, and storage occurs entirely on the user's own device. Zero data flows to Dissipate's servers. The user is processing their own data on their own device for their own purposes. Dissipate has no visibility into and no control over this processing.

**GDPR obligations**: None as a controller for Tier 1. The user is their own data controller for their personal use. Dissipate's obligations are limited to providing adequate information in the extension's privacy notice so users understand what Tier 1 does and does not involve.

The HMAC pseudonymization key in Tier 1 is generated locally and held only on the user's device. Dissipate does not hold re-identification means and never receives the data.

### Tier 2 — Server Sync

**Role**: Data Controller

In Tier 2, the user explicitly opts in to sending pseudonymized observations to Dissipate's servers. Dissipate determines: (a) what data is collected (the observation schema in design spec Section 4.3), (b) how it is pseudonymized (HMAC-SHA-256 with locally held keys), (c) what it is used for (CIB detection, model training, global intelligence feeds), and (d) how long it is retained (see ADR-014). Dissipate therefore clearly determines the purposes and means of processing.

**Obligations as controller**:

- **Art. 13/14 notices**: Dissipate must provide a full privacy notice to extension users (Art. 13, direct collection) and, to the extent practicable, make the processing of third-party data subjects publicly known (Art. 14, indirect collection). The privacy notice must identify Dissipate as controller, state the lawful basis for each category of processing, describe data subject rights, and document retention periods.
- **Data Subject Access Requests (DSARs)**: Dissipate must respond to DSARs from extension users within one month (Art. 12(3)). The architecture of HMAC pseudonymization means Dissipate cannot directly identify Tier 2 records for a data subject without the user's HMAC key; the DSAR response procedure must account for this.
- **Art. 32 security**: Technical and organizational measures appropriate to the risk must be in place. ENISA-recommended encryption (AES-256-GCM at rest, TLS 1.3 in transit) and HMAC pseudonymization satisfy this obligation (research 012, Sections 4.1–4.4).
- **Art. 33/34 breach notification**: A personal data breach must be notified to the competent supervisory authority within 72 hours. Individual notification to data subjects is required unless the data was encrypted with keys that were not compromised in the breach (ENISA Art. 34(3)(a) exemption analysis, research 012 Section 4.7).
- **Art. 30 Records of Processing Activities (RoPA)**: Dissipate must maintain a RoPA documenting all Tier 2 processing activities, their legal basis, retention periods, and security measures.
- **DPIA (Art. 35)**: Systematic monitoring of social media activity at scale is a high-risk processing category. A DPIA must be completed before Tier 2 data collection begins in the EU. The DPIA must cover the extension user data flows and the third-party data subject processing (see ADR-011).

### Tier 3 — Anonymous Contribution

**Role**: Data Controller (with reduced obligations if aggregated signals fall outside GDPR personal data scope)

In Tier 3, only aggregated signals leave the device — counts, hashes, and statistical summaries, not individual observations. Nebula-style cryptographic thresholding (design spec Section 2.1) prevents Dissipate from reconstructing individual feeds. However, GDPR applies unless Dissipate can demonstrate that the received aggregates do not constitute personal data for Dissipate.

Whether Tier 3 aggregated signals constitute personal data for Dissipate depends on whether Dissipate could, with reasonable effort, link the signals to an identified or identifiable natural person. If the cryptographic thresholding is properly implemented and Dissipate holds no re-identification means for Tier 3 signals, the EDPB 01/2025 analysis suggests the received data may fall outside the GDPR definition of personal data for Dissipate's purposes. This analysis must be documented and reviewed by legal counsel before Tier 3 processing begins at scale.

**Obligations**: If Tier 3 aggregated signals are confirmed to fall outside GDPR scope for Dissipate, the controller obligations are materially reduced. If the analysis is uncertain, treat as controller with the same obligations as Tier 2 pending legal review.

### Third-Party Data Subjects (Accounts Being Observed)

For the pseudonymized data about observed social media accounts, Dissipate is a **Data Controller** in Tier 2/3 pipelines, operating under legitimate interest (see ADR-011). Dissipate determines the purposes and means of processing this data. The obligations are those described under Tier 2 above, with the additional requirement to maintain a Legitimate Interest Assessment.

### Enterprise API Customers

Enterprise customers who receive access to Dissipate's processed intelligence (aggregate campaign data, API outputs) are **independent Data Controllers** for their downstream use of that data. Dissipate provides aggregate intelligence, not individual-level personal data as a primary product. The API outputs are campaign-level and account-score-level summaries, not raw observation data tied to identified individuals.

To limit co-controller exposure, Dissipate must ensure:

- The API outputs provided to enterprise customers do not constitute personal data (i.e., are aggregated to the point where individuals cannot be identified), or
- Where API outputs do include pseudonymized individual-level data (e.g., per-account coordination scores for high-confidence CIB accounts), a data processing agreement or joint controller arrangement under Art. 26 must be in place.

Enterprise contracts must include appropriate data processing clauses consistent with GDPR Art. 28 where Dissipate is processing personal data on the enterprise customer's behalf, or Art. 26 joint controller clauses where both parties independently determine processing purposes.

## Consequences

### Positive

- Clear accountability mapping across all three tiers. Each tier has defined obligations, preventing gaps in compliance accountability.
- Tier 1 has zero GDPR controller obligations, which makes it the default and lowest-risk entry point for new users. This supports the "local-first" privacy design and the data flywheel model (design spec Section 2.3).
- The analysis of Tier 3 aggregated signals potentially falling outside GDPR personal data scope, if confirmed by legal review, significantly reduces compliance burden for the anonymous contribution path — making it attractive to privacy-conscious contributors.

### Negative

- Tier 2 triggers full controller obligations, including DPIA, DPO assessment (Dissipate should assess whether its processing is of a scale and nature requiring a mandatory DPO under Art. 37), breach notification, and DSAR handling. These require dedicated operational processes before Tier 2 can launch.
- The DSAR response procedure for pseudonymized data is non-trivial: Dissipate cannot straightforwardly retrieve "all data about User X" because records are indexed by HMAC pseudonym, not by user identity. The procedure must be designed and documented before Tier 2 launches.
- Enterprise API agreements require legal review to determine whether each data product constitutes personal data and whether Art. 26 or Art. 28 arrangements are required. This adds complexity to enterprise sales.

### Neutral

- A Data Protection Officer (DPO) assessment is required before Tier 2 launches: Art. 37(1)(b) requires a DPO where the core activities consist of processing personal data at large scale. Dissipate's legal counsel should advise on whether the scale of Tier 2 processing triggers a mandatory DPO. Even if not mandatory, appointing a DPO voluntarily is recommended given the sensitivity of the processing.
- The Records of Processing Activities (RoPA) required under Art. 30 must separately document each tier, each category of data subject (extension users, third-party observed accounts), each lawful basis, and each retention period. The RoPA is a living document that must be updated when processing activities change.
- DPIA must be completed before Tier 2 data collection begins in the EU. The DPIA output — including any identified residual risks — must be reviewed by legal counsel and, if required by the relevant supervisory authority's DPIA list, submitted for prior consultation under Art. 36.
