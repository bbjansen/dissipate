# ADR-011: GDPR Lawful Basis — Legitimate Interest for Third-Party Data Subjects

**Date**: 2026-05-17
**Status**: Accepted
**Deciders**: Dissipate Core Team
**Category**: Legal/Compliance

## Context

Dissipate's Tier 2 and Tier 3 pipelines collect and analyse pseudonymized metadata about social media accounts that have not consented to Dissipate's processing. These "third-party data subjects" are publicly posting on social media platforms, but GDPR applies regardless: pseudonymized data remains personal data as long as any party holds the re-identification means (EDPB Guidelines 01/2025 on Pseudonymisation).

Two primary lawful bases under GDPR Article 6 are candidates:

- **Art. 6(1)(a) — Explicit consent**: Operationally impossible. Dissipate observes accounts through the feeds of opted-in extension users; the observed accounts are not Dissipate users and cannot practicably be asked to consent.
- **Art. 6(1)(f) — Legitimate interest**: Requires a documented three-part test (legitimate interest pursued, necessity, balancing against data subjects' rights). The EDPB and multiple national DPAs have accepted this basis for public-interest research and investigative journalism involving publicly posted data, subject to appropriate safeguards (research 003, GDPR Compliance Framework section).

A third potential basis — **Art. 6(1)(e) (public task)** — does not apply because Dissipate is not a public authority or charged with an official public task by EU or Member State law.

For **extension users** (Tier 2/3 opt-in contributors), the lawful basis is separately and unambiguously **Art. 6(1)(a) — explicit consent**, which is freely given at account creation and withdrawable at any time by downgrading to Tier 1.

## Decision

Use **GDPR Article 6(1)(f) — legitimate interest** as the lawful basis for processing pseudonymized data about third-party social media accounts (those being observed, not the extension users).

The three-part legitimate interest assessment (LIA) is satisfied as follows:

**1. Legitimate interest pursued**

Detecting coordinated inauthentic behavior (CIB) and influence operations constitutes a genuine public interest. CIB operations undermine democratic discourse, electoral integrity, and press freedom. Dissipate fills a documented research gap created by the shutdown of CrowdTangle (August 2024) and the collapse of academic access to platform data following API restrictions. The purpose is narrowly defined: CIB detection and public-interest research outputs. It is not marketing, profiling for commercial purposes, or surveillance.

**2. Necessity test**

Processing is limited to what is necessary to detect coordination patterns:

- Only publicly posted content and behavioral metadata are collected; no private messages or non-public data are accessed (see design spec Section 4.4).
- Raw post text is processed in-flight (for embedding, hashing, and cognitive tuple extraction) and then discarded; it is never stored persistently (design spec Section 4.3, `text_hash` field; research 003 Section 1).
- Account identifiers are HMAC-pseudonymized at the point of collection in the browser extension, before any data leaves the user's device. The HMAC key is held locally and never transmitted to Dissipate servers.
- Media is not stored; only perceptual hashes (pHash, dHash) and CLIP embeddings are retained.
- The minimum data necessary for temporal coordination analysis is the set of fields defined in the observation schema (design spec Section 4.3); no additional attributes are collected.

**3. Balancing test — impact on data subjects**

The privacy impact on third-party data subjects is mitigated by:

- Processing only content they have chosen to make publicly visible on social media platforms.
- HMAC pseudonymization (ENISA-recommended technique per research 012, Section 1.2) such that individual accounts are not identifiable in stored data without the HMAC key, which remains on the contributing user's device.
- No raw text storage, limiting re-identification from content.
- Purpose limitation: data is used only for CIB detection. Dissipate does not sell individual-level data or use it for advertising.
- Data retention limits (see ADR-014) that restrict the period during which re-identification could theoretically occur.
- Local differential privacy applied to behavioral features before transmission (research 003 Section 1, NIST SP 800-226 alignment).

Reasonable data subjects who are publicly posting on social media platforms can expect that their publicly visible posts may be observed and studied for research purposes, including by tools used by researchers and journalists. The EDPB has recognized this expectation in its guidance on social media research. The balancing test favors Dissipate's processing.

**Research exemption (Art. 89)**

The ground truth dataset and published research outputs derived from Dissipate's analysis are additionally covered by GDPR Art. 89 exemptions for scientific research. Art. 89 provides that Member States may provide derogations from data subject rights (notably access, rectification, and erasure under Arts. 15–20) where personal data is processed for research purposes and the exercise of those rights would seriously impair achievement of the research purpose.

**Ongoing obligations**

A documented Legitimate Interest Assessment must be maintained and reviewed annually, or whenever the scope or nature of processing materially changes. The LIA must address all three tests explicitly and be available to supervisory authorities on request (GDPR Art. 5(2) accountability principle).

Art. 21 objection rights must be honored: data subjects who become aware of Dissipate's processing and object on grounds relating to their particular situation must have their objection considered. The HMAC pseudonymization architecture means Dissipate cannot link an objection to stored pseudonymized records without the HMAC key; the procedure for handling such objections must be documented in the privacy notice.

## Consequences

### Positive

- Operationally feasible: does not require consent from every observed social media account, which would make the platform non-functional.
- Consistent with how academic researchers, investigative journalists, and trust-and-safety organizations process public social media data. Dissipate's approach is aligned with established practice in this domain.
- The EDPB has recognized legitimate interest as an appropriate basis for public-interest research involving publicly posted social media data, subject to the safeguards Dissipate already implements.
- The open-source server codebase (AGPL-3.0, per research 006) makes the processing auditable, strengthening the argument that processing is transparent and proportionate.

### Negative

- Legitimate interest can be challenged by data subjects exercising Art. 21 objection rights. Dissipate must have a documented procedure for responding to such objections, even under the pseudonymized architecture.
- The LIA must be actively maintained. If processing scope expands (new data types, new platforms, new analytical purposes), the LIA must be re-evaluated before processing begins.
- Higher accountability burden compared to a purely consent-based model: the three-part test must be demonstrably satisfied and documented.
- Some EU Member States (notably Germany under its stricter BDSG interpretation, and Austria) apply legitimate interest more restrictively for online data processing. Legal review by jurisdiction-specific counsel is recommended before Dissipate processes data from users in these jurisdictions at scale.

### Neutral

- The separate lawful basis for extension users (explicit consent, Art. 6(1)(a)) is unaffected by this decision. Extension users consent clearly and can withdraw at any time by downgrading to Tier 1.
- The distinction between the lawful basis for third-party data subjects (legitimate interest) and for extension users (consent) must be clearly documented in Dissipate's Records of Processing Activities (GDPR Art. 30) and reflected in the public privacy notice.
- A Data Protection Impact Assessment (DPIA) under GDPR Art. 35 is required before Tier 2 data collection begins at scale, given that systematic monitoring of social media at scale is listed as a high-risk processing category by several DPAs. The DPIA must address legitimate interest as the lawful basis (see ADR-013).
