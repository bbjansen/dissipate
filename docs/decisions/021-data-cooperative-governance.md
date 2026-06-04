# ADR-021: Data Cooperative Governance Model

**Date**: 2026-05-17
**Status**: Accepted
**Deciders**: Dissipate Core Team
**Category**: Product

## Context

Dissipate's technical architecture establishes a three-tier consent model (ADR-010) that governs privacy, data flow, and individual contributor consent. The tier model answers the question: _what data leaves your device and under what conditions?_ It does not answer the governance questions that sit above the data layer: _who decides what the pooled intelligence is used for? Who can authorize new use cases? Who enforces the fiduciary obligations Dissipate makes to contributors? Who speaks for contributors if a platform, regulator, or funder attempts to redirect the mission?_

These are not abstract questions. Without a formal governance layer, the answers default to: _Dissipate's staff decides, unilaterally, with no structural accountability mechanism._ For a platform whose value proposition rests on contributor trust — asking users to allow a browser extension to observe their social media feed and share pseudonymized observations for a public-benefit mission — this is an unacceptable governance posture.

**The data cooperative framing.** Petreski & Cheong (ICIS 2024; arXiv 2504.10058, 2025) define data cooperatives by five characteristics: cooperativism, data-subject-centeredness, subversiveness, collective action, and fiduciary responsibility. Dissipate's governance model is designed to satisfy all five characteristics of a data cooperative. When fully operational, it will demonstrate: contributors collectively pool observations to detect CIB — a mission that benefits them collectively and the public broadly; no individual contributor's data is more privileged than any other; the platform's existence is subversive with respect to the social media platforms whose manipulation it exposes; the mission can only be accomplished through collective action at scale; and the pooled data must be used exclusively for the declared mission — the fiduciary obligation is what distinguishes a data cooperative from a surveillance platform that wraps its data extraction in altruistic branding.

This framing is not cosmetic. It differentiates Dissipate from aggregation platforms that collect behavioral data for commercial purposes and call it a "community." It creates a recognizable governance structure that regulators, academic partners, and institutional buyers understand. It aligns with the data cooperative literature's growing influence on EU data governance policy, including the Data Governance Act (DGA), which explicitly recognizes data cooperatives and data altruism organizations as governance categories.

**The governance gap.** ADR-010 establishes that Dissipate is a data cooperative in mission and in data flow design, but defers its governance implementation to a separate decision. That deferred decision is this ADR. Specifically:

- The tiered consent model ensures contributors control what data leaves their device. It does not ensure contributors have any say in how pooled data is used after it reaches the server.
- Guardian-tier contributors (trust score 0.8–1.0, design spec Section 11.2) exercise human review authority over campaign classifications — this is data quality governance. It does not constitute mission governance; Guardians currently have no formal mechanism to influence what campaigns Dissipate investigates, what research partnerships are formed, or what Dissipate staff is permitted to do with the pooled intelligence.
- There is no structural mechanism for contributors to learn how the data they contributed was used, to challenge use cases they believe exceed the mission scope, or to hold Dissipate accountable for fiduciary obligations beyond the privacy policy document.

**The Guardian-tier connection.** Guardians are Dissipate's highest-trust contributors. They have demonstrated sustained commitment to the platform's mission through verified contribution history. They exercise judgment in the most sensitive operations the platform performs — campaign state transitions, dispute review, and quorum decisions. The community oversight committee is composed of elected Guardians. This creates structural continuity between data quality governance (Guardian role in the detection pipeline) and mission governance (oversight committee role in the cooperative). The committee is not a separate institution imposed on top of Dissipate; it is an extension of the Guardian tier's existing governance role into the mission layer.

**The fiduciary obligation gap.** Dissipate makes implicit fiduciary promises to contributors: "your pseudonymized observations will be used to detect coordinated inauthentic behavior and for no other purpose." Without a formal fiduciary obligation with defined scope and enforcement, this promise has no structural meaning. A future Dissipate leadership team could, under financial pressure, use the pooled data for advertising targeting, law enforcement cooperation, or political campaign analysis — all of which are prohibited uses that many contributors would object to strenuously. The fiduciary obligation specified in this ADR converts the implicit promise into a formal, monitored, community-accountable commitment.

**Transparency reports.** Contributors who cannot see how their data was used have no mechanism to verify that fiduciary obligations are being honored. Transparency reporting — aggregate statistics on what the platform detected, what data requests it received, how models were retrained — is the minimum necessary accountability mechanism for a platform making fiduciary claims. The reporting cadence (quarterly) and minimum content are specified in this decision to ensure the reports are operational requirements, not aspirational statements.

## Decision

Dissipate operates as a **data cooperative**: contributors collectively govern the shared intelligence pool for a public-benefit mission (CIB detection and research). Governance operates through the following mechanisms.

### Governance Structure

**Community Oversight Committee**

A five-member community oversight committee is elected annually from the Guardian tier (trust score 0.8–1.0). Guardians are eligible to stand for election after a minimum of six months at Guardian rank. Elections are conducted by ranked-choice vote open to all Tier 2 and Tier 3 contributors with at least three months of active participation. Committee terms are one year; members may serve a maximum of two consecutive terms before a mandatory one-year gap.

The committee's powers are advisory over product decisions and authoritative over the following specific matters:

| Matter                                                                        | Committee authority                                                           |
| ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Proposed new data use cases not covered by the current mission scope document | Veto power; requires committee approval before staff may proceed              |
| Transparency report content and accuracy                                      | Review and public attestation required before publication                     |
| Mission scope document amendments                                             | Must be approved by community vote (see below) before committee endorses      |
| Law enforcement cooperation requests (absent a court order)                   | Veto power; staff may not cooperate without committee approval                |
| Fiduciary obligation breach allegations                                       | Standing to initiate formal review; findings published in transparency report |

**Community Vote**

An annual community vote is held on: (1) the mission scope document — a short, plain-language document defining what the pooled data may be used for and what it may not be used for; (2) any proposed amendment to the fiduciary obligations specified in this ADR; (3) the composition of the oversight committee (via the election described above).

Voting is open to all Tier 2 and Tier 3 contributors with at least three months of active participation. Tier 2 (server sync) and Tier 3 (anonymous contribution) are mutually exclusive operating modes per ADR-010. A contributor operates in exactly one tier at any given time. Voting eligibility requires three months of active contribution in either Tier 2 or Tier 3. Tier 1 contributors are not eligible to vote, because Tier 1 contributors do not contribute to the pooled data pool — they are users of the local intelligence capability, not participants in the data cooperative. Votes are conducted asynchronously over a 14-day window to accommodate global time zones and contributor availability. The vote threshold for mission scope amendments is a simple majority of participating eligible contributors; constitutional amendments to the governance structure itself require a two-thirds majority.

**Staff Discretion**

The following matters remain within staff discretion without requiring community vote or committee approval:

- Product feature development and roadmap decisions
- Technical infrastructure and architecture changes
- New platform support (adding a new social media platform to the collection layer)
- Pricing and commercial tier structure
- Partnership agreements with research institutions where the partnership does not require new data use cases beyond the current mission scope

Staff discretion is bounded by the mission scope document and the fiduciary obligations in this ADR. Any staff action that would require using pooled contributor data beyond the mission scope requires committee approval before proceeding.

### Fiduciary Obligations

Dissipate staff are bound by a fiduciary obligation to use pooled contributor data exclusively for purposes within the current, community-ratified mission scope. The following uses are explicitly prohibited absent a court order and, where applicable, committee approval:

- **Advertising targeting**: pooled data may not be used to train, enrich, or inform advertising targeting models or segments, whether for Dissipate's own advertising or for any third party.
- **Political campaign assistance**: pooled data may not be used to inform or assist political campaigns, PACs, or electoral strategy, on any side of any election.
- **Commercial surveillance**: pooled data may not be sold to, licensed to, or shared with commercial entities for purposes other than CIB detection research collaborations governed by formal data use agreements.
- **Law enforcement cooperation without court order**: pooled data may not be provided to law enforcement, intelligence agencies, or government bodies except in response to a valid court order. Voluntary cooperation, even with a stated public-safety rationale, requires committee approval.
- **Model training for unrelated purposes**: pooled data and the models trained on it may not be used to train or fine-tune models for purposes unrelated to CIB detection, even where those purposes might otherwise be considered beneficial.

The fiduciary obligation is enforced through: (1) the oversight committee's standing to investigate and report on alleged breaches; (2) annual transparency reports that must disclose all uses of pooled data during the reporting period; (3) the community vote mechanism, which gives contributors the ability to amend the scope and sanction breaches through democratic means.

### Transparency Reports

Transparency reports are published quarterly. Minimum required content:

| Section                | Required disclosures                                                                                                                                                                                                   |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Campaign intelligence  | Aggregate count of campaigns detected, confirmed, retracted, and disputed in the reporting period; platform distribution; detection method breakdown (algorithmic vs. Guardian-review-triggered)                       |
| Contributor statistics | Tier distribution of active contributors; trust score distribution across the contributor base; Guardian tier count and turnover                                                                                       |
| Data requests          | Count and disposition of all data requests received from law enforcement, governments, platforms, or legal entities; count of court orders received and complied with; count of requests refused and basis for refusal |
| Model retraining       | Events in which detection models were retrained; causes (scheduled cadence, data quality events, false positive/negative rate degradation); aggregate description of training data composition changes                 |
| Fiduciary compliance   | Committee attestation that no uses of pooled data outside the mission scope occurred in the reporting period; disclosure of any committee reviews conducted and their outcomes                                         |
| Governance activity    | Community vote results; committee election results; mission scope document changes; any constitutional amendments                                                                                                      |

Transparency reports are reviewed by the oversight committee before publication. The committee provides a written attestation of accuracy or, where it has concerns, a written minority statement published alongside the report. Reports are published on the Dissipate website and archived publicly.

### Data Cooperative Membership

Data cooperative membership — the status of being a participant in the collective intelligence pool with associated governance rights — is free for all Tier 2 and Tier 3 contributors. There is no membership fee. Governance rights (voting eligibility, oversight committee candidacy) are gated on participation history (minimum three months of active contribution), not on payment tier or subscription status. Pro and Analyst subscribers who are also Tier 2/3 contributors have the same governance rights as Free tier contributors. Governance rights are not transferable and are not stratified by subscription level.

## Consequences

### Positive

- The data cooperative framing and governance structure differentiate Dissipate from surveillance-adjacent aggregation platforms at a structural level, not merely a rhetorical one. Contributors, institutional buyers, regulators, and academic partners can point to a concrete governance mechanism — an elected committee, a published mission scope, a fiduciary obligation, quarterly transparency reports — when assessing Dissipate's trustworthiness. This is materially stronger than a privacy policy.
- Regulatory alignment: the EU Data Governance Act (DGA) explicitly recognizes data cooperatives and data altruism organizations, providing a favorable regulatory classification for a platform matching Dissipate's model. GDPR Article 6(1)(f) legitimate interest arguments are strengthened when a formal public-benefit governance structure is in place. The governance structure provides a documented legal basis for processing that a purely commercial aggregation model cannot claim.
- Contributor trust: contributors in sensitive professions (journalists, activists, researchers in authoritarian jurisdictions) who are asked to allow a browser extension to observe their social media feed need assurance beyond a privacy policy. The data cooperative governance model — with its fiduciary obligations, committee oversight, and transparency reporting — provides structural assurance that the pooled intelligence will not be redirected against them or toward purposes they did not consent to.
- The Guardian tier's existing data quality governance role is extended into mission governance through the oversight committee, creating institutional continuity without requiring a separate governance institution. Contributors who have already invested in the platform's data quality are the most credible stewards of its mission scope.

### Negative

- Governance overhead is real and operationally expensive. Annual elections require a voting mechanism, candidate nomination processes, and a quorum of eligible contributors large enough to produce a legitimate result. Quarterly transparency reports require staff time to compile, committee time to review, and publication infrastructure to maintain. Community votes require facilitation, communication, and dispute resolution if results are contested. This is fixed operational cost that scales modestly with contributor base size but is non-trivial from the first election. At early stage, before the contributor base is large, elections and votes may produce low participation that undermines the democratic legitimacy they are intended to confer.
- The fiduciary obligation restricts Dissipate's strategic flexibility. Future revenue pressures — commercial partnerships, government contracts, platform licensing deals — may involve data use cases that fall outside the mission scope. In each case, Dissipate must either obtain community approval (which may not be granted) or decline the opportunity. This is by design, but it means the governance structure constrains the commercial option space in ways that pure-staff-discretion governance would not.
- The overlap between Guardian-tier data quality governance (campaign review, dispute resolution) and oversight committee mission governance creates a concentration of influence in a small group of high-trust contributors. A coordinated bloc within the Guardian tier could, over time, capture the oversight committee and influence mission scope decisions in ways that reflect their particular interests rather than the contributor population as a whole. The cross-partisan bridging weighting applied to Guardian dispute votes (design spec Section 11.6) mitigates this in the data pipeline; analogous diversity requirements for the oversight committee composition may need to be added if capture becomes a documented risk.

### Neutral

- The community oversight committee holds advisory power over product decisions and authoritative power over a defined set of mission-scope matters. It does not hold veto power over product features, technical architecture, pricing, or commercial strategy. This distinction is essential and must be communicated clearly and repeatedly to contributors: the committee governs how the data is used, not how the product is built or sold. Failure to communicate this distinction will produce expectation mismatch — contributors who believe the committee governs all Dissipate decisions will experience the committee's actual scope as a betrayal of the governance promise, even if the committee is operating exactly as specified in this ADR.
- Data cooperative membership is free for all Tier 2 and Tier 3 contributors. The governance structure does not create a premium governance tier, a paying-member class, or any stratification of voting rights by subscription level. This is intentional — the data cooperative's legitimacy depends on governance rights being equally distributed across contributors, regardless of commercial relationship. It also means Dissipate cannot generate revenue from governance participation, and should not attempt to do so.
- The minimum participation threshold for governance eligibility (three months of active contribution) excludes new contributors from voting in their first quarter. This is a deliberate anti-manipulation measure: it prevents an adversarially coordinated group from creating a large number of accounts immediately before a vote to capture the outcome. The tradeoff is that contributors who join near election time cannot participate until the following election cycle. This is an acceptable friction given the manipulation risk.

## Implementation Status

**As of 2026-05-19:**

**The entire cooperative governance layer described in this ADR is aspirational.** None of the governance mechanisms specified here are implemented:

- **No community oversight committee exists.** No election mechanism, no committee data model, no committee powers enforcement.
- **No community voting system exists.** No vote infrastructure, no eligibility checks, no vote tallying.
- **No mission scope document exists.** The fiduciary obligations described in this ADR are not formalized in a user-facing document.
- **No transparency reports are generated or published.** The quarterly reporting cadence and minimum content requirements exist only in this ADR.
- **No fiduciary obligation enforcement exists.** The prohibited uses (advertising targeting, political campaign assistance, commercial surveillance, law enforcement cooperation) are policy statements without technical or legal enforcement mechanisms.
- **No data use agreement versioning exists** beyond the enterprise API key scope mechanism in the STIX/TAXII module (ADR-040).

The data cooperative framing is used in internal documentation and design discussions. It has not been operationalized into governance infrastructure. This ADR describes the intended governance model for when the contributor base reaches sufficient scale to justify the operational overhead of elections, committees, and transparency reporting.
