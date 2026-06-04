# ADR-015: Cross-Border Data Transfer Mechanism

**Date**: 2026-05-17
**Status**: Accepted
**Deciders**: Dissipate Core Team
**Category**: Legal/Compliance

## Context

GDPR Chapter V (Arts. 44–49) restricts the transfer of personal data to countries outside the EU/EEA unless one of the following conditions is met:

1. **Adequacy decision** (Art. 45): The European Commission has decided that the destination country provides an adequate level of protection. Current adequacy decisions include: UK (post-Brexit, under review), US (under the EU-US Data Privacy Framework, 2023), Japan, South Korea, Israel, Switzerland, Canada (partial), and others.
2. **Appropriate safeguards** (Art. 46): In the absence of an adequacy decision, appropriate safeguards must be in place, typically via Standard Contractual Clauses (SCCs, EC Decision 2021/914), Binding Corporate Rules, or approved codes of conduct.
3. **Derogations** (Art. 49): For specific situations such as explicit consent, performance of a contract, or important reasons of public interest.

Dissipate's Tier 2/3 data includes pseudonymized personal data from EU residents. The design spec targets cloud infrastructure (AWS, GCP, Azure — design spec Section 14) for the primary SaaS deployment, and enterprise on-premise deployments as a secondary model (design spec Section 2.4, Enterprise tier). The primary cloud providers operate regions within the EU/EEA (AWS eu-west-1 in Ireland, eu-central-1 in Frankfurt; GCP europe-west1 in Belgium, europe-west4 in the Netherlands; Azure West Europe in the Netherlands, North Europe in Ireland), but also offer services from non-EU regions that may be involved in control plane operations, support functions, or backup replication.

The cross-border transfer risk is most acute for:

- **Enterprise customers** outside the EU/EEA requesting API access to Dissipate's processed intelligence.
- **Cloud provider sub-processors** that may process or access data from non-EU locations (support access, global control plane operations, cross-region replication).
- **On-premise enterprise deployments** where the customer's infrastructure is located outside the EU/EEA.
- **Research collaborations** where Dissipate shares data with academic institutions outside the EU/EEA.

The Schrems II judgment (Court of Justice of the EU, July 2020) invalidated the EU-US Privacy Shield and established that SCCs alone are insufficient if the legal framework of the destination country enables government access to transferred personal data without effective judicial redress. Supplementary technical measures — specifically encryption with EU-held keys and pseudonymization — are required alongside SCCs to maintain an adequate level of protection when transferring data to high-surveillance jurisdictions.

The EU-US Data Privacy Framework (2023) re-establishes US adequacy for organizations certified under the framework, but remains politically vulnerable: a change in US executive policy or a further CJEU challenge could invalidate it. Reliance on DPF adequacy must be hedged with SCC fallback.

ENISA guidance (research 012, Section 2, Art. 3 analysis) specifies that where data transits non-EU infrastructure, end-to-end encryption with EU-held keys ensures that GDPR territorial protections travel with the data regardless of where the data is physically stored or processed.

## Decision

### Primary deployment: EU/EEA region infrastructure

The primary Dissipate SaaS deployment uses cloud infrastructure exclusively in EU/EEA regions:

- **AWS**: `eu-west-1` (Ireland) as primary region; `eu-central-1` (Frankfurt) as secondary for failover and backup.
- **GCP**: `europe-west1` (Belgium) as primary; `europe-west4` (Netherlands) as secondary.
- **Azure**: `westeurope` (Netherlands) as primary; `northeurope` (Ireland) as secondary.

Selecting EU/EEA regions as primary deployment eliminates the cross-border transfer issue for the default SaaS product: data does not leave the EU/EEA in the ordinary course of operation, and GDPR Chapter V does not apply.

**Control plane caveat**: Cloud providers' global control planes (billing, identity management, support tooling) may involve personnel and systems outside the EU/EEA accessing metadata about the deployment. This is addressed through:

- Restricting support access to EU-based support teams where the cloud provider offers this option.
- Including the cloud provider as a sub-processor in the Records of Processing Activities (Art. 30) with the provider's Standard Contractual Clauses as the transfer mechanism for any residual control plane data flows.
- Selecting cloud provider regions with local data residency commitments where available.

### Enterprise customers outside EU/EEA: Standard Contractual Clauses

For enterprise customers in non-EEA jurisdictions who receive access to Dissipate's API outputs, Standard Contractual Clauses (SCCs, EC Decision 2021/914, Controller-to-Controller module where Dissipate and the enterprise customer are independent controllers, or Controller-to-Processor module where Dissipate processes on the customer's behalf) are the primary transfer mechanism.

The 2021 SCCs replaced the older 2010/2004 SCCs and are aligned with the post-Schrems II supplementary measures framework. SCCs must be executed before any data transfer to the enterprise customer begins.

**US-based enterprise customers**: The EU-US Data Privacy Framework (DPF, 2023) provides adequacy for US organizations certified under the framework. Before relying on DPF adequacy:

- Verify the enterprise customer's current DPF certification at the US Department of Commerce DPF list.
- Note that DPF certification is self-certified and must be renewed annually; verification must be repeated before each annual renewal.
- Maintain SCCs as a contractual fallback in the enterprise agreement so that if DPF is invalidated, the transfer remains covered.

**UK-based enterprise customers**: The UK adequacy decision (post-Brexit) provides adequacy for transfers from the EU to the UK. The UK's own adequacy decision for the EU (under UK GDPR) applies in the reverse direction. Monitor the UK adequacy decision, which is subject to periodic review and could be revoked.

**Other jurisdictions**: SCC execution is required. A Transfer Impact Assessment (TIA) must be conducted before enabling data access for enterprise customers in jurisdictions without adequacy decisions, particularly those with broad government surveillance powers (including but not limited to: US without DPF certification, China, Russia, India, Australia under the CLOUD Act-equivalent ACCESS Act).

### On-premise enterprise deployments: Customer's own jurisdiction

Enterprise customers who deploy Dissipate's server software on their own infrastructure (design spec Section 2.4, Enterprise tier "on-premise option") process data in their own jurisdiction under their own GDPR (or equivalent) obligations. The on-premise deployment sidesteps the cross-border transfer issue: Dissipate does not transfer data to the customer; the customer runs Dissipate's open-source code on their own infrastructure.

In this model:

- Dissipate provides software (AGPL-3.0 licensed, research 006), not data.
- The enterprise customer is the sole data controller for all data processed on their infrastructure.
- Dissipate has no ongoing data processing relationship after software delivery.
- The enterprise agreement should make this responsibility allocation explicit.

This model eliminates transfer concerns entirely and is a strong argument for prioritizing the on-premise enterprise offering for customers in jurisdictions with complex transfer requirements.

### Research collaborations with non-EU institutions

When sharing data with non-EU academic institutions under research data use agreements, the applicable transfer mechanism depends on the institution's jurisdiction. For US institutions, DPF or SCCs apply. For institutions in other jurisdictions, SCCs plus TIA apply.

Research data shared under Art. 89 exemptions must be:

- Pseudonymized or anonymized to the greatest extent possible before transfer.
- Subject to a data use agreement that binds the recipient to use the data only for the stated research purpose and to apply equivalent pseudonymization standards.
- Limited to the minimum necessary for the research purpose.

### Supplementary technical measures (Schrems II compliance)

The following technical measures are required as supplementary safeguards for all transfers under SCCs, consistent with ENISA guidance (research 012, Section 2, Art. 3 analysis and Art. 32(1)(a) guidance):

1. **Encryption in transit**: TLS 1.3 for all data in transit between EU infrastructure and enterprise customers or non-EU cloud services. This ensures that even if the transmission path crosses non-EU networks or systems, the content is not accessible to intermediaries.

2. **Encryption at rest**: AES-256-GCM for all personal data stored in the EU infrastructure. The encryption keys are held within the EU jurisdiction. If data is accessed by a non-EU entity (e.g., cloud provider support staff), the encrypted data is unintelligible without the keys, which remain in EU jurisdiction.

3. **Pseudonymization**: HMAC pseudonymization of account identifiers means that data transferred to enterprise customers does not contain plaintext platform identifiers. The HMAC key remains with Dissipate (or, for Tier 2 extension data, with the contributing user's device). Enterprise customers receiving pseudonymized data cannot re-identify individuals without the key, which Dissipate does not provide to enterprise customers.

4. **Key management sovereignty**: Encryption and pseudonymization keys are generated and stored within EU jurisdiction (cloud KMS in EU regions, or HSM within EU data centers). This ensures that even if a foreign government issues a legal demand to a US-headquartered cloud provider, the keys necessary to decrypt or re-identify the data are held by Dissipate in the EU and are subject to EU law, not the foreign jurisdiction's compelled disclosure rules.

### Transfer Impact Assessments

A TIA is required before enabling data access for non-EU enterprise customers in jurisdictions without adequacy decisions. The TIA must assess:

1. The legal framework of the destination country with respect to government access to personal data.
2. Whether the legal framework provides effective judicial redress for EU data subjects.
3. Whether the supplementary technical measures (encryption, pseudonymization, key management sovereignty) are sufficient to protect the data against the specific risks identified.
4. The residual risk after supplementary measures, and whether it is acceptable.

The TIA must be documented and available to the supervisory authority on request. For high-risk jurisdictions (those identified by the EDPB as having problematic government access regimes), the TIA should be reviewed by external legal counsel with expertise in the destination country's surveillance law.

## Consequences

### Positive

- Default EU-region deployment eliminates cross-border transfer complexity for the overwhelming majority of users and for the primary SaaS product. The most common deployment scenario is fully GDPR-compliant without requiring any Chapter V analysis.
- SCCs under EC Decision 2021/914 are well-understood, widely accepted by supervisory authorities, and can be executed at speed as part of the enterprise sales process.
- Pseudonymization with EU-held keys provides a strong technical argument that even if data transits non-EU infrastructure, the content is not intelligible to non-EU parties. This reduces the risk rating in any TIA.
- On-premise enterprise deployments sidestep the transfer issue entirely, which is a commercially attractive feature for enterprise customers in jurisdictions with complex transfer requirements (notably customers subject to data localization laws in India, China, or Russia).
- The open-source server codebase (AGPL-3.0) makes the on-premise model feasible: customers can audit the code and deploy it on their own infrastructure without depending on Dissipate for data.

### Negative

- EU-region primary deployment may result in higher latency for users and enterprise customers in non-EU regions (US, Asia-Pacific, Latin America). This is a real-world performance consideration that affects the product experience for non-EU users. CDN and edge caching (TLS-terminated at EU origin) can mitigate some of this, but database query latency is bounded by geography.
- SCCs require active monitoring: the legal landscape for cross-border transfers evolves continuously (Schrems II, DPF, ongoing CJEU cases). The enterprise agreement template must be reviewed and updated whenever the SCC framework changes. Legal counsel should be engaged to monitor developments and update the template.
- The EU-US Data Privacy Framework remains politically uncertain. Any future US executive order affecting US intelligence surveillance practices could trigger a new CJEU challenge. Relying solely on DPF adequacy without SCC backup in enterprise agreements would be imprudent.
- TIAs add lead time to the enterprise sales process for customers in jurisdictions without adequacy decisions. For complex jurisdictions, TIA preparation may require external legal counsel engagement, adding cost.
- Cloud provider control plane data flows are a residual risk even with EU-region primary deployment. The supplementary measures (encrypted data, EU-held keys) mitigate but do not eliminate this risk for metadata associated with the deployment.

### Neutral

- Self-hosted enterprise deployments sidestep the transfer issue entirely. This is an architectural argument for prioritizing and investing in the on-premise enterprise offering, particularly for customers in high-risk jurisdictions or jurisdictions with mandatory data localization requirements.
- The HMAC pseudonymization architecture (keys held locally in the extension, not on Dissipate's servers) means that even Dissipate cannot re-identify individual observations without the contributing user's key. This makes the data Dissipate actually holds less sensitive for cross-border transfer purposes than raw observation data would be.
- Research data sharing under Art. 89 exemptions requires data use agreements that contractually bind research partners to equivalent pseudonymization standards. This is standard practice in academic data sharing and does not require custom legal instruments beyond what research institutions typically already have in place.
- The adequacy status of the UK post-Brexit is subject to periodic review by the European Commission and could be revoked. Enterprise agreements with UK customers should include SCC as a fallback mechanism even while UK adequacy is in force.
