# 006 — Licensing & Open Source Strategy

**Date**: 2026-05-17
**Status**: Active
**Tags**: `licensing`, `open-source`, `legal`, `strategy`

---

## Context

Decision on how to license Dissipate's components, balancing community trust, academic reproducibility, legal protection, and operational security against adversarial evasion.

## 1. Decision

### Key Finding

**Hybrid open source model with proprietary operational intelligence.** Open source everything users trust, keep operational parameters (weights, rules, thresholds) proprietary to prevent adversarial evasion.

## 2. Licensing by Component

### Key Finding

**Each component is licensed at the level of trust required from its stakeholders.** The extension is MIT/Apache 2.0 (inspectable by users), the server is AGPL-3.0 (transparent data handling, blocks closed forks), detection algorithms are open source (academic reproducibility), and model weights are proprietary (adversarial evasion prevention).

| Layer                                                | License                                 | Rationale                                                                                                     |
| ---------------------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Browser extension                                    | MIT or Apache 2.0                       | Trust requirement — users must audit what runs in their browser; extensions are inspectable JS anyway         |
| Server / data pipeline                               | AGPL-3.0                                | Transparency about data handling; GDPR auditability; AGPL prevents closed forks running as competing services |
| Detection algorithms                                 | Open source (same as server)            | Academic reproducibility and peer review                                                                      |
| Trained model weights / thresholds / detection rules | Proprietary, continuously updated       | Operational intelligence — this is what adversaries would exploit to evade detection                          |
| Curated ground truth dataset                         | Restricted access (research agreements) | Sensitive data with potential re-identification risk; shared via formal data use agreements                   |

## 3. Rationale

### Key Finding

**Open sourcing the algorithm while keeping model weights proprietary is the correct balance.** Publishing the algorithm enables academic peer review and regulatory trust; publishing weights would hand adversaries an evasion roadmap. This is the same model used by antivirus vendors: documented engine, proprietary signature database.

### Why open source the extension

- Users install code that reads their social media feed — opaque code is a non-starter for trust
- Browser extensions are JavaScript; the source is already inspectable by anyone who installs it
- Closed extension buys zero adversarial advantage and costs community trust

### Why open source the server

- Users send data to the server — "what do you do with my data?" must be answerable with code
- GDPR compliance becomes auditable and provable
- Demonstrates good faith to regulators

### Why AGPL specifically for the server

- Requires anyone running a modified version as a service to share their changes
- Prevents fork-and-close competitive exploitation
- Standard choice for open-core SaaS infrastructure (MongoDB precedent, later changed; Grafana, Nextcloud)

### Why keep model weights proprietary

- Publishing the detection algorithm is fine — it tells adversaries _how_ detection works
- Publishing current weights/thresholds/rules tells adversaries _what_ is currently being detected
- Analogous to antivirus: engine is documented, signature database is proprietary and continuously updated
- Does NOT compromise academic reproducibility — papers describe methods, not operational parameters

### Legal advantages of open source

- Demonstrates good faith and transparency to regulators
- GDPR compliance is provable when code is auditable
- EU Digital Services Act (DSA) requires platforms to provide data access to vetted researchers — open source aligns with DSA intent
- Academic/research framing provides additional legal shelter
- "Our code is public, our methods are peer-reviewed" is a strong defense if challenged

## Sources

- [AGPL-3.0 License](https://www.gnu.org/licenses/agpl-3.0.en.html)
- [EU Digital Services Act](https://digital-strategy.ec.europa.eu/en/policies/digital-services-act-package)
