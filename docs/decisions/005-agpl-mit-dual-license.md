# ADR-005: AGPL-3.0 for Server, MIT for Browser Extension

**Date**: 2026-05-17
**Status**: Accepted
**Deciders**: Dissipate Core Team
**Category**: Technical

## Context

Dissipate is an open-source platform pursuing a commercial SaaS model. The system has two structurally distinct components — a browser extension installed on user devices, and a server-side data pipeline operated centrally — each with different trust requirements, different adversarial exposure profiles, and different commercial considerations. A single license applied uniformly to both would either over-restrict the extension (harming community adoption) or under-protect the server (enabling fork-and-close exploitation). A component-specific licensing strategy is therefore necessary.

Beyond the two deployable components, the system also encompasses detection algorithm code, trained model weights, and a curated ground truth dataset. Each of these assets has a different relationship to community trust, academic reproducibility, and competitive advantage.

**The browser extension.** Users install the extension because they want to understand what is happening in their social media feed. Installing code that reads your social media feed and processes your browsing behaviour requires a high degree of trust. That trust is earned by being transparent about what the code does. This is not primarily an ideological argument — it is a practical one. Browser extensions are JavaScript; the source is already accessible to anyone who installs the extension and opens DevTools. A closed-source extension provides zero adversarial advantage (adversaries can read the code anyway) and costs substantial community trust. MIT license (or Apache 2.0) is appropriate: permissive, widely understood, compatible with academic and commercial use, and clearly signals that users are free to audit, fork, and redistribute.

**The server and data pipeline.** Users send their pseudonymized observations to a central server. The governing question is: what do you do with my data? Under GDPR, this question must be answerable not just with a privacy policy document but with auditable code. Open-sourcing the server transforms GDPR compliance from a claim into a verifiable fact. Any researcher, regulator, or journalist can read the processing logic and confirm that the code does what the privacy policy says it does. However, a permissive license (MIT/Apache) would allow a competitor to take the entire server codebase, operate it as a competing service, and contribute nothing back. This is the fork-and-close pattern that has harmed multiple open-source projects (MongoDB, Redis, Elasticsearch). AGPL-3.0 prevents this: its network use clause requires anyone who runs a modified version of the server as a service to publish their modifications. This is the same protection chosen by Grafana, Nextcloud, and other open-core SaaS platforms.

**Detection algorithm code.** The detection algorithms — the graph analysis, temporal correlation, behavioral feature extraction, and ML model architectures — are published under the same AGPL-3.0 license as the server. Publishing algorithms enables academic peer review, supports reproducibility, and allows researchers to build on the methodology. Knowing how detection works does not allow an adversary to evade detection effectively, because evasion requires knowing the current operational parameters (weights, thresholds, decision boundaries), not the algorithm family.

**Trained model weights and detection rules.** The trained weights, threshold values, and continuously updated detection rules are proprietary. Publishing the current weights tells adversaries exactly what behavioral signatures are triggering alerts today. This is the antivirus analogy: the engine architecture is documented and peer-reviewed, but the signature database is proprietary and updated continuously. Academic reproducibility does not require operational parameters — papers describe methods, not the specific values that happen to be effective against the current campaign landscape.

**Curated ground truth dataset.** The ground truth dataset of confirmed CIB campaigns is sensitive in multiple dimensions: it may contain behavioral data about real accounts, it is commercially valuable, and unrestricted publication could enable adversaries to reverse-engineer what patterns the system is trained to detect. Access is granted via formal data use agreements with qualified researchers, following the precedent of established academic data-sharing frameworks.

**EU Digital Services Act alignment.** The DSA requires large platforms to provide data access to vetted researchers. Dissipate is not a large platform subject to DSA, but its open-source posture aligns with the DSA's intent and provides a strong regulatory posture if the platform scales into DSA scope. Open-sourcing the server and algorithms demonstrates good faith to regulators and supports the legitimate interest basis under GDPR Article 6(1)(f).

## Decision

Apply the following licenses by component:

| Component                                 | License                                            |
| ----------------------------------------- | -------------------------------------------------- |
| Browser extension                         | MIT (or Apache 2.0)                                |
| Server and data pipeline                  | AGPL-3.0                                           |
| Detection algorithm code                  | AGPL-3.0 (same as server)                          |
| Trained model weights and detection rules | Proprietary, continuously updated                  |
| Curated ground truth dataset              | Restricted access via research data use agreements |

Enterprise customers who cannot accept AGPL-3.0 copyleft terms for on-premise deployment may be offered a separate commercial license under a dual-licensing arrangement. The dual-licensing option does not affect the open-source publication; AGPL-3.0 remains the default.

## Consequences

### Positive

- GDPR compliance is demonstrable rather than asserted: any regulator, researcher, or user can verify that the server processes data as described in the privacy policy. This is a materially stronger compliance posture than a closed-source system with a privacy policy document.
- AGPL-3.0's network use clause prevents the fork-and-close pattern that has weakened other open-source projects. A competitor who takes the server codebase and runs it as a service must publish their modifications.
- MIT on the extension maximises community adoption and academic integration. Researchers building on Dissipate's collection methodology can incorporate the extension code without license restrictions.
- Publishing detection algorithms enables academic peer review and citation, which strengthens the platform's credibility with institutional buyers (newsrooms, NGOs, trust-and-safety teams) and regulatory bodies.
- EU DSA alignment provides a defensible regulatory posture as the platform scales and as DSA enforcement matures.

### Negative

- AGPL-3.0 may deter some enterprise integrators who have policies against copyleft licenses in their technology stack. Legal review is required before any enterprise customer deploys the server on-premise. This is mitigated by the dual-licensing option but adds friction to the enterprise sales process.
- Dual-licensing commercial agreements require legal infrastructure to draft, execute, and enforce. This is a fixed cost that must be incurred before the first enterprise on-premise customer.
- Proprietary model weights require a secure, continuously updated distribution mechanism that is separate from the open-source repository. Operationally, this means maintaining two distinct release pipelines.

### Neutral

- The split between open algorithm code and proprietary weights is well-established in the security industry and is not novel. It does not compromise academic reproducibility: papers describe methods and report results, not the operational threshold values in effect at publication time.
- The data use agreement model for the ground truth dataset follows standard academic data-sharing practice (cf. Stanford's Social Media Data Collective, Meta's CrowdTangle successor access controls). It is not a barrier to legitimate research collaboration.
