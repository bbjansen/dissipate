# ADR-007: Nebula Crypto Thresholding over Pure Local Differential Privacy for Tier 3

**Date**: 2026-05-17
**Status**: Accepted
**Deciders**: Dissipate Core Team
**Category**: Technical

## Context

Dissipate's Tier 3 operating mode allows users to contribute anonymous aggregated signals without exposing individual observations to the server. This privacy mechanism must prevent the server from reconstructing individual feeds while preserving enough statistical signal for population-level CIB detection — specifically, narrative frequency, coordination pattern counts, and hashtag co-occurrence histograms.

Two candidate approaches were evaluated:

**Pure Local Differential Privacy (LDP)**: Clients add calibrated noise to their data locally before it leaves the device, such that no server-side adversary can reconstruct individual contributions, regardless of what else the server knows. RAPPOR (Google) and Apple's emoji/Safari-domain telemetry are the canonical production deployments. The privacy guarantee requires no trust in the server, but the noise magnitude necessary to achieve meaningful privacy degrades the resulting histograms substantially.

**Brave's Nebula (Shamsabadi, Snyder, Giles, Bellet, Haddadi; arXiv 2409.09676, ACM CCS 2025)**: A sample-and-threshold protocol developed by Brave Research in collaboration with Inria, Université de Montpellier, and Imperial College London. Clients submit to a cryptographic thresholding layer that accumulates individual contributions without revealing them; the server receives an aggregate count for a given key only when at least *k* clients have submitted the same signal. Individual contributions below threshold are never exposed. The protocol's formal privacy proof gives differential privacy guarantees equivalent to central DP without requiring the server to see individual values.

The signals Dissipate needs from Tier 3 contributors are inherently histogram-shaped: "how many users in this cohort saw narrative X in the past hour?", "how many feeds exhibited co-timed posting with account cluster Y?". Nebula is specifically optimised for this query shape.

The Nebula paper's benchmark on U.S. Census data quantifies the utility difference: pure LDP achieves **88% worse utility** than central differential privacy for histogram estimation. Nebula closes this gap by using cryptographic thresholding rather than noise injection — the mechanism preserves signal where many clients agree (high-frequency coordination patterns, which are exactly the CIB signals of interest) while suppressing rare individual observations.

Client-side overhead for the Nebula submission protocol is 0.0036 seconds and 0.0016 MB per batch, which is negligible within the extension's existing sync cycle. The paper references a Brave Research open-source implementation (brave-experiments/Nebula-CCS2025); verify availability before use, as the repository was not yet publicly accessible at the time of writing.

For context on epsilon budget: NIST SP 800-226 recommends ε ∈ [1, 5] for aggregate data publication. Tier 3 signals will be calibrated within this range, with the specific value determined by sensitivity analysis on the target signal types during implementation.

## Decision

Use Nebula-style cryptographic thresholding for Tier 3 anonymous contributions rather than pure Local Differential Privacy.

Tier 3 clients will submit candidate signals (narrative category identifiers, co-timing cluster keys, hashtag co-occurrence pairs) to a threshold aggregation layer. The server receives a count for a given key only when at least *k* independent contributors submitted it, where *k* is the privacy threshold parameter. Below-threshold signals are cryptographically suppressed. The scheme provides differential privacy with ε in the NIST SP 800-226 range of 1–5, without requiring clients to inject noise that would degrade the histogram utility that CIB detection depends on.

The Brave Research implementation (brave-experiments/Nebula-CCS2025, referenced in the paper) will be evaluated as the baseline once publicly available; adaptation to Dissipate's signal schema will be required.

## Consequences

### Positive

- 88% better utility than pure LDP at equivalent formal privacy guarantees (Nebula paper benchmark on Census data), directly improving the quality of population-level CIB signals derived from Tier 3 contributions
- Strong formal differential privacy proof — the guarantee is cryptographic, not reliant on server policy
- Protocol design validated by Brave researchers; published at ACM CCS 2025
- Negligible client overhead (0.0036s, 0.0016 MB per submission) — transparent to users
- Naturally suited to the histogram-shaped signals (narrative frequency, coordination counts) that CIB detection requires

### Negative

- More complex implementation than naive LDP: requires adapting or integrating the Nebula cryptographic layer rather than applying a standard noise function locally
- Not every Tier 3 signal maps cleanly to the histogram query shape that Nebula optimises for; signals with high cardinality or continuous distributions will require binning or approximation before submission
- The cryptographic thresholding introduces a minimum contributor threshold before any signal becomes visible, which may delay detection of emerging, small-scale coordination events

### Neutral

- The ε budget for Tier 3 signals will be set within the NIST SP 800-226 range (1–5); exact parameterisation requires sensitivity analysis per signal type during implementation
- Tier 3 signals are a supplement to, not a replacement for, Tier 2 pseudonymized observations; the detection pipeline does not depend exclusively on Tier 3 quality
- The Brave Research open-source implementation provides a starting point; the adaptation surface is primarily the signal schema mapping, not the cryptographic core
