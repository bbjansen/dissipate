# ADR-006: Keyed HMAC Pseudonymization and Differential Privacy over k-Anonymity

**Date**: 2026-05-17
**Status**: Accepted
**Deciders**: Dissipate Core Team
**Category**: Technical

## Context

Dissipate collects social media account identifiers and behavioral metadata from opted-in extension users. The data includes account identifiers (user IDs, display names), posting timestamps, engagement metrics (likes, shares, reply counts), co-URL co-occurrence, image hashes, and text embeddings derived from post content. This data must be pseudonymized before it leaves the user's device and before it is stored on the server, in compliance with GDPR and consistent with EDPB Guidelines 01/2025 on pseudonymisation.

Three broad approaches exist for privacy-preserving collection of behavioral data: k-anonymity (and its extensions l-diversity and t-closeness), differential privacy (DP), and keyed HMAC pseudonymization. The choice is not merely a compliance checkbox — it determines whether the system retains sufficient signal for coordination detection, whether it can withstand re-identification attacks, and whether the privacy guarantee is quantifiable or merely asserted.

**Why k-anonymity fails for this data.** k-anonymity ensures that each record in a published dataset is indistinguishable from at least k-1 other records across the quasi-identifier attributes. The approach presupposes that quasi-identifiers can be identified and generalized without destroying analytical value. For social media behavioral data, this presupposition fails on both counts. Temporal behavioral data — the specific sequence of posting times, interaction patterns, and content engagements — is itself a quasi-identifier. Rocher, Hendrickx, and de Montjoye (Nature Communications, 2019) demonstrated that 99.98% of Americans are re-identifiable from 15 demographic attributes; behavioral trajectories are substantially more identifying than demographics because they are continuous, high-dimensional, and unique at the individual level. Gadotti et al. (Science Advances, 2024) — "Anonymization: The imperfect science of using data while preserving privacy" — showed that k-anonymity, l-diversity, and t-closeness all suffer from the curse of dimensionality on behavioral datasets: quasi-identifier selection is arbitrary, enabling claims of anonymity that do not survive adversarial re-identification attempts. The Future of Privacy Forum's analysis of high-dimensional datasets (year unconfirmed) reached the same conclusion specifically for temporal behavioral sequences. Even at k=100, groups can be re-identified when behavioral profiles are sufficiently unique. This is not a marginal concern — it is the expected outcome for the data type Dissipate processes.

EDPB Guidelines 01/2025 addressed this directly. The Guidelines decline to endorse k-anonymity as a sufficient pseudonymization measure for high-dimensional behavioral data and require that pseudonymization techniques provide technical guarantees against re-identification, not merely statistical arguments. k-anonymity does not provide such guarantees.

**Keyed HMAC pseudonymization.** HMAC-SHA256 applied to account identifiers with a 256-bit secret key satisfies EDPB 01/2025 requirements when the key is held separately from the data. A party who holds the pseudonymized dataset but not the key cannot reverse the pseudonym to the original identifier by dictionary attack, rainbow table lookup, or brute force — the HMAC key space is computationally intractable without the key. Re-identification requires key compromise, not merely database access. This is a technical guarantee, not a statistical one. Under the Advocate General opinion cited in EDPB 01/2025, pseudonymized data shared with a party that lacks re-identification means may not constitute personal data if the re-identification risk is non-existent or insignificant; keyed HMAC where the key is held locally satisfies this threshold.

Critically, pseudonymization in Dissipate happens at collection — inside the browser extension, in a Web Worker — before any data leaves the user's device. The HMAC key is generated locally and never transmitted. The server receives only pseudonymized identifiers and can correlate observations from the same account across time (because the HMAC is deterministic) without ever holding or inferring the original identifier.

**Differential privacy on behavioral features.** Pseudonymizing identifiers is necessary but not sufficient. Behavioral features — posting frequency, engagement ratios, interaction timing intervals — remain quasi-identifiers even when account names are replaced with HMACs, because sufficiently extreme behavioral patterns are unique to specific individuals. Differential privacy addresses this through the Laplace mechanism: calibrated random noise is added to behavioral features before they are stored or transmitted, providing a formal, quantifiable bound on the privacy loss incurred by including any individual's data in the dataset. The epsilon parameter controls the tradeoff between privacy protection and analytical utility. NIST SP 800-226 (2025) recommends epsilon in the range of 1–5 for data publication purposes. Within this range, the Dissipate pipeline retains sufficient signal for coordination detection — population-level behavioral patterns (the signal of interest) are preserved while individual-level precision (the re-identification risk) is degraded.

Local differential privacy is applied on-device, in the extension, before transmission. This means the Dissipate server never receives unnoised behavioral features from any individual user.

**Differential privacy on text embeddings.** Text embeddings present a specific additional risk. Morris et al. (EMNLP, 2023) demonstrated the Vec2Text attack: given a text embedding, an adversary can reconstruct an approximation of the original text with non-trivial accuracy. If embeddings are stored without modification, the original post content is recoverable even if the raw text is discarded. DP noise added to the embedding vector at calibrated epsilon defeats this attack by ensuring the noised vector does not permit reconstruction of the original text. The pipeline processes text as: raw text → embedding model → add Laplace noise → store noised vector → discard raw text. The raw text is never stored; the noised embedding supports cosine similarity search for coordination detection but not Vec2Text reconstruction.

**Key management.** The HMAC key is the critical operational dependency. It is generated locally at extension install, stored in the browser's local storage (access restricted to the extension), and never transmitted to the server. Key loss means that historical pseudonyms become permanently unlinkable — no re-identification is possible but also no future correlation with existing pseudonymized records is possible for that user. Key compromise triggers a GDPR Article 33 breach notification obligation, since the compromised key enables re-identification of all records generated with it. Separate keys per installation (rather than a shared fleet key) limit the blast radius of any individual key compromise.

## Decision

Apply keyed HMAC-SHA256 (256-bit key, locally generated per installation) to all account identifiers at the point of collection, inside the browser extension's Web Worker, before any data is written to local storage or transmitted to the server. Apply Laplace mechanism differential privacy to behavioral features (posting frequency, engagement ratios, timing intervals) on-device before transmission, with epsilon calibrated in the 1–5 range per NIST SP 800-226. Apply Laplace noise to text embedding vectors before storage, at calibrated epsilon sufficient to defeat Vec2Text reconstruction, then discard the raw text. Never store or transmit unnoised behavioral features or raw text to the server. Never transmit HMAC keys off-device.

Do not use k-anonymity, l-diversity, or t-closeness as primary pseudonymization measures for behavioral data. These techniques may be applied as supplementary aggregation thresholds on server-side aggregate analytics outputs (minimum group size k ≥ 50 before publishing aggregate statistics) but not as the privacy mechanism for individual observation records.

## Consequences

### Positive

- GDPR compliance is grounded in technical guarantees rather than statistical arguments. HMAC pseudonymization satisfies EDPB 01/2025 requirements; DP provides a quantifiable privacy loss bound. Both are auditable and provable, not asserted.
- Re-identification of the pseudonymized dataset requires HMAC key compromise, not merely database access. The server holds no information that would allow it to link a pseudonym to an original account identifier.
- Local DP and on-device pseudonymization mean the server never holds unnoised individual behavioral data. This limits the scope of any server-side breach: an attacker who compromises the database obtains pseudonymized, noised records that do not reconstruct to original identifiers or exact behavioral profiles.
- The DP epsilon range of 1–5 is consistent with NIST SP 800-226 recommendations for aggregate data publication and with empirical findings from applied DP deployments (including Apple's on-device telemetry and Google's RAPPOR). For Dissipate's coordination detection use case, the relevant population-level patterns — coordinated burst posting, synchronized co-URL sharing — are preserved at epsilon=1–5 because they manifest as systematic deviations from baseline, not as precise individual measurements.
- Vec2Text attack mitigation through DP-noised embeddings allows the pipeline to use text embeddings for similarity search (coordination detection) without storing recoverable text content.

### Negative

- HMAC key management is operationally critical. Key loss results in permanent unlinkability for all records generated with that key — historical pseudonyms cannot be correlated with future observations for the affected user. Key compromise requires GDPR Article 33 breach notification and key rotation across all affected records.
- Per-installation key management increases operational complexity relative to a fleet-wide shared key. A shared key would simplify operations but would also mean that a single key compromise affects all users simultaneously.
- Laplace noise introduces measurement error on behavioral features. Features at the boundary of significance thresholds may be noise-shifted across decision boundaries, affecting the precision of individual-level coordination scores. This is an acceptable tradeoff given the legal and trust benefits; the pipeline's detection relies on systematic patterns across many observations, not individual-level precision.

### Neutral

- k-anonymity remains useful as a supplementary floor on published aggregate statistics (minimum group size k ≥ 50 before publishing any aggregate) but is not the primary privacy mechanism. Its application as an aggregation threshold is appropriate and uncontroversial; the rejection here is specifically of k-anonymity as a pseudonymization technique for individual behavioral records.
- The on-device processing architecture (pseudonymization and DP noise applied in the browser extension before transmission) is independently motivated by the tiered consent model: Tier 1 users who do not sync to the server still benefit from pseudonymization for their local storage. The privacy architecture does not require a separate implementation path for Tier 1 and Tier 2 users.

## Implementation Status

**As of 2026-05-19:**

**Implemented:**

- HMAC-SHA256 pseudonymization of account identifiers is implemented on-device in the extension's Web Worker. Keys are generated locally per installation and stored in `chrome.storage.local`. Keys are never transmitted.
- The `dp_epsilon` field is present on all observation records and enforced as NOT NULL in the database schema. CI validates this invariant.
- Server-side Gaussian noise is applied to text embedding vectors before storage, defeating Vec2Text reconstruction.

**Not implemented:**

- **DP noise on behavioral features is not implemented on-device.** ADR specifies Laplace noise on engagement metrics (likes, reposts, replies, views) applied in the extension before transmission. The extension passes raw engagement values with `dp_epsilon: 0.5` as metadata only — no actual Laplace noise is injected. The `dp_epsilon` field is a label, not a mechanism. The privacy guarantee for behavioral features exists in documentation but not in code.
- **Embedding noise uses Gaussian distribution, not Laplace as specified.** The ADR specifies Laplace mechanism differential privacy. The server-side implementation applies Gaussian noise to embeddings. While both provide DP guarantees, the formal epsilon interpretation differs between mechanisms.
- **Noise is applied server-side, not on-device.** The ADR specifies that DP noise is applied in the extension before transmission, so the server never receives unnoised data. The current implementation applies noise on the server after receiving raw embeddings. This means the server holds unnoised embedding vectors transiently during processing.
