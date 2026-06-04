# ADR-010: Local-First Three-Tier Consent Model

**Date**: 2026-05-17
**Status**: Accepted
**Deciders**: Dissipate Core Team
**Category**: Technical

## Context

Dissipate collects data from opted-in users via a browser extension installed on their personal devices. The platform spans two distinct value propositions: a Personal View (individual feed analysis, bot scoring) that must work without any server relationship, and a Global View (campaign-level intelligence, aggregate detection) that requires observations from many contributors to function.

These two propositions create a tension. Users who install for personal protection may not want to contribute data to a shared pool. Users who want to contribute for the public-good mission may not want their individual observations stored on a server. Users in sensitive professions (journalists, activists, researchers in authoritarian jurisdictions) may want the mission-contribution benefit without the individual-observation exposure. The naive binary (on/off data sharing) serves none of these cases well.

**Academic validation of tiered consent**: Choice architecture research (Schwartz, 2004; Iyengar & Lepper, 2000) consistently finds that perceived control increases when users have meaningful options, but that friction and regret increase with the number of choices. Korff & Böhme (SOUPS 2014) demonstrate this in a privacy-specific context: users confronted with larger arrays of privacy options report more negative feelings, experience more regret, and are less satisfied than those offered a constrained set. More than three distinct tiers is counterproductive — a complex matrix of toggles reduces participation. Three clear choices is the well-supported optimum from choice architecture applied to consent UX.

Khalid, Ahmed & Kim (Sensors 2023) formalises privacy definitions for dynamic consent management systems. Their framework uses differential privacy, decentralisation, and zero-knowledge proofs to provide privacy guarantees within a tiered model. Dissipate's architecture implements compatible techniques: pseudonymization at Tier 2, Nebula-style cryptographic thresholding at Tier 3 (see ADR-007).

**Data cooperative governance framing (Petreski & Cheong, ICIS 2024; arXiv 2504.10058, 2025)**: Data cooperatives are defined by five characteristics — cooperativism, data-subject-centeredness, subversiveness, collective action, and fiduciary responsibility. Dissipate's community model maps onto this framework: users collectively pool observations for a public-benefit mission (detecting CIB), with transparent governance over what is shared, how it is used, and who benefits. Framing Dissipate as a data cooperative aligns the governance model with the mission and distinguishes it from surveillance-adjacent data aggregation platforms.

**Local storage feasibility**: Notion's 2024 migration from IndexedDB to SQLite WASM + OPFS demonstrated 20% faster page navigation across all modern browsers. The wa-sqlite OPFSCoopSyncVFS handles databases exceeding 1 GB with stable performance. This validates Tier 1's ability to run a complete local observation store with SQL queries (joins, aggregations, window functions) against a growing history of locally collected data, without any server dependency.

**Local ML feasibility**: Transformers.js v3 runs sentence-transformer embeddings in-browser at approximately 30 MB quantized model size and 100 ms latency. ONNX Runtime Web runs a bot-scoring classifier at under 5 MB and under 50 ms. A Chrome extension running client-side phishing detection ML (arXiv 2409.10547, 2024) validates the feasibility of this approach under strict browser extension memory and latency constraints. Together, these establish that Tier 1 can provide meaningful analytical value — bot scores, local embedding similarity, coordination pre-checks — without any network traffic.

**Platform detection risk**: Social media platforms monitor for automated API access and scraping. An extension that makes network calls on every page load is more detectable than one that accumulates observations locally and syncs infrequently. Tier 1's zero-network-traffic model eliminates detection risk entirely; Tier 2 and 3 minimise it through batched, infrequent sync patterns.

**Upgrade path design**: Tier 1 can demonstrate its own limitations to the user organically. When a Tier 1 user encounters a campaign that the local model scores ambiguously but which the global detection system has already characterised with high confidence, the extension can surface: "Global campaign data is available — sync to see active campaigns." This is a friction-minimal, contextual prompt to upgrade tiers, triggered by a genuine limitation encounter rather than a generic marketing upsell.

## Decision

Implement a three-tier operating model with opt-in progression. Users select their tier at install and can change it at any time.

**Tier 1 — Local-Only**: Zero network traffic to Dissipate servers. All observation collection, processing, and display occurs on-device. Storage via SQLite WASM + OPFS in a Web Worker. ML inference via Transformers.js (embeddings) and ONNX Runtime Web (bot scoring). No account required. The extension functions as a standalone product.

**Tier 2 — Server Sync**: Pseudonymized observations (content fields hashed, identifiers keyed-HMAC'd) sync to Dissipate's central server. The user receives global intelligence in return: campaign alerts, updated detection model weights, cross-platform coordination scores. An account is required; a free API key is issued at account creation.

**Tier 3 — Anonymous Contribution**: Only aggregated signals leave the device, via Nebula-style cryptographic thresholding (see ADR-007). No individual observations are transmitted. The server receives counts for a given signal key only when a minimum of _k_ contributors submitted the same signal. An account is required for threshold coordination. This tier accommodates users who wish to contribute to the mission but cannot consent to individual observation sync — journalists, activists, researchers in sensitive jurisdictions.

The data cooperative framing is explicit in user-facing communication: contributors are collectively governing shared intelligence for a public-benefit mission, with fiduciary responsibility for how the pool is used.

## Consequences

### Positive

- Zero-friction entry: Tier 1 requires no account, no network configuration, and no consent decisions beyond installing the extension. Immediate local value (bot scores, feed analysis) drives adoption without creating a data collection relationship
- GDPR data controller obligations activate only at Tier 2 and above; Tier 1 creates no controller/processor relationship with Dissipate
- Platform detection risk is minimal at all tiers: Tier 1 generates zero Dissipate-bound traffic; Tier 2 and 3 use infrequent batched sync indistinguishable from normal extension API activity
- Tier 3 provides a meaningful contribution path for privacy-sensitive users who would otherwise be excluded from the data cooperative entirely — journalists and activists in sensitive jurisdictions can contribute to global intelligence without individual observation exposure
- The data cooperative framing aligns governance with mission and differentiates Dissipate from surveillance-adjacent aggregation platforms
- Three tiers aligns with choice architecture research (Schwartz, 2004; Iyengar & Lepper, 2000; Korff & Böhme, SOUPS 2014): perceived control is maximised, friction is controlled

### Negative

- Tier 1 users provide no data network effect — they consume local analysis capability but do not contribute to the global intelligence pool. The data flywheel (more contributors → better models → better scores → more installs) does not activate for Tier 1-only users
- Tier 3 aggregated signals are less informationally rich than Tier 2 individual pseudonymized observations. Campaign detection accuracy is lower when trained primarily on Tier 3 contributions; Tier 2 data is the primary training signal
- Three tiers add product complexity: onboarding, in-extension UI, documentation, and support must explain the distinction between tiers clearly enough that users self-select correctly
- Tier 1's local-only operation is bounded by the quality of models that fit within browser extension constraints (~30–150 MB); larger or more capable models require server-side processing available only at Tier 2+

### Neutral

- Users can change tier at any time; downgrading from Tier 2 to Tier 1 stops future syncs but does not delete already-synced observations from the server (a data deletion request is required for that, per GDPR Article 17)
- The extension prompts for tier upgrade when Tier 1 limitations are encountered in context (e.g., "No global campaign data available — sync to see active campaigns") rather than via generic marketing prompts
- SQLite WASM + OPFS is the Tier 1 storage engine; IndexedDB serves as a fallback for browsers without OPFS support, with reduced query performance
- The data cooperative governance model (voting rights, transparency reports, community oversight) is a product and legal layer on top of the technical tier model; its specific implementation is deferred to a separate decision

## Implementation Status

**As of 2026-05-19:**

**Implemented:**

- Three-tier consent model is implemented in the extension UI and popup. Users select their tier at install and can change it at any time.
- Tier 1 local storage via wa-sqlite + OPFS is implemented and functional.
- Tier 2 server sync with HMAC pseudonymization is implemented end-to-end.
- Tier upgrade prompts in context (when Tier 1 limitations are encountered) are implemented.

**Not implemented:**

- **Tier 3 cryptographic thresholding (Nebula) is not implemented.** ADR-010 specifies Tier 3 as "Anonymous Contribution" where only aggregated signals leave the device via Nebula-style cryptographic thresholding — individual observations are never transmitted. The current Tier 3 implementation sends full individual observations to the server, including `text_excerpt`. This is the opposite of the ADR's privacy guarantee. The `Tier3IngestionService` exists server-side to receive these observations, but no client-side aggregation or thresholding logic exists. Tier 3 currently behaves identically to Tier 2 from a data flow perspective.
- **Local ML (Transformers.js + ONNX Runtime Web) is completely absent.** ADR-010 specifies Transformers.js v3 for sentence-embedding similarity and ONNX Runtime Web for bot scoring as Tier 1 capabilities. Neither library is installed. No model files, no inference code, no Web Workers for ML exist in the extension. The `bot_score` field exists in the observation schema but is always null.
- **IndexedDB fallback for browsers without OPFS** is referenced in the ADR but not implemented. The extension falls back to in-memory SQLite, not IndexedDB.
