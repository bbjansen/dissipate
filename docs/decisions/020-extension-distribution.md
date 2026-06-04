# ADR-020: Browser Extension Distribution Strategy

**Date**: 2026-05-17
**Status**: Accepted
**Deciders**: Dissipate Core Team
**Category**: Technical

## Context

Dissipate's browser extension is the sole data collection surface for the platform. All consumer adoption, data flywheel activation, and public-benefit mission delivery flow through the extension. Distributing it reliably, maintaining it through store review cycles, and surviving adversarial removal attempts are therefore existential operational concerns — not incidental logistics.

**The platform review risk.** Both Chrome Web Store (CWS) and Firefox Add-ons (AMO) have policies that prohibit extensions from collecting and transmitting user browsing data without explicit, prominently disclosed consent. Dissipate's Tier 2/3 sync — where pseudonymized observations of social media feeds are transmitted to a central server — is precisely the category of data collection that triggers heightened review and, in some cases, removal. This is not a hypothetical risk. Two directly analogous tools were removed or shut down under platform pressure:

- **NYU Ad Observer** (2021–2023): A research browser extension that crowdsourced political advertising data from Facebook. Meta pressured Apple to remove it from the App Store, arguing it violated Facebook's ToS. The tool was ultimately disabled, ending one of the most significant ongoing ad transparency research efforts.
- **Stanford Internet Observatory** (2024): Although not a browser extension, SIO was dismantled partially as a result of political and legal pressure following its role in election integrity research. The lesson is broader than app store review: institutions doing adversarially sensitive research can be targeted through platform policy levers at scale.

Dissipate faces the same risk vector. Any distribution channel that depends on a single gatekeeper is a single point of failure.

**CWS policy compliance.** MV3 (Manifest V3) has been required for all new Chrome extensions since June 2024, and existing MV2 extensions are no longer accepted in the Web Store. MV3 is the only path for CWS distribution. CWS review scrutinizes four areas relevant to Dissipate: (1) data collection disclosure — the listing must explicitly state what data is collected, transmitted, and retained; (2) remote code execution — prohibited; all logic must be bundled in the extension package; (3) host permissions scope — permissions must be narrowly scoped to declared platforms with justification; (4) obfuscated code — prohibited; all JS must be human-readable before minification. Dissipate's open-source codebase (MIT-licensed extension, per ADR-005) and a publicly linked privacy policy are the primary substantive defenses during review.

**AMO (Firefox Add-Ons).** Firefox adopted MV3 compatibility beginning with Firefox 127 (May 2024), while retaining backward compatibility with MV2. AMO accepts both manifest versions as of this writing. AMO is generally more permissive toward research-oriented tools and has a published commitment to extension diversity. AMO submission requires source code submission for any minified or bundled build, which Dissipate's open-source posture accommodates without friction. Review timeline is approximately one to seven days for new submissions. For researchers in high-risk jurisdictions or those operating in environments where Chrome distribution may be compromised, Firefox is the recommended default, both because of AMO's more favorable policy posture and because Firefox on Android supports browser extensions — a marginal but meaningful coverage extension over desktop Chrome (see design spec Section 17.7).

**Enterprise and researcher side-loading.** Organizations — newsrooms, NGOs, universities, investigative teams — may prefer or require deploying the extension outside of store pipelines. Reasons include: institutional IT policies that restrict the Chrome Web Store, the need to pin a specific extension version without auto-update, air-gapped or high-security network environments, and the desire to fork or customize the extension under MIT licensing. Chrome enterprise policy (via `ExtensionInstallForcelist` group policy) and Firefox enterprise policy both support side-loading extensions without CWS or AMO dependency. This path requires IT deployment infrastructure at the organization (MDM or group policy management), but it is a fully supported deployment path, not a workaround.

**Update server risk.** A proprietary update server would allow Dissipate to push code to users' browsers without any store review. This introduces two unacceptable risks: (1) a trust risk — contributors extending trust to Dissipate are entitled to assume that code running in their browser has been reviewed by an independent party; (2) a security risk — a compromised update server could deliver malicious code to tens of thousands of browsers simultaneously. Browser vendors review extension updates specifically to detect and block this attack pattern. Dissipate must not operate a proprietary update server. All code updates must flow through CWS and AMO review pipelines, using the standard extension update mechanism. The additional release latency (typically one to seven days for AMO; faster for CWS expedited review) is an acceptable tradeoff for the independent security audit the review process provides.

**Removal contingency.** If the extension is removed from CWS — whether due to a platform ToS complaint, a policy violation finding, or political pressure — the impact is bounded:

- The Firefox AMO version continues to function and auto-update independently.
- Existing CWS installations stop receiving automatic updates but continue to function; MV3 does not disable itself on removal from the store.
- Side-loaded enterprise deployments are unaffected.
- The open-source codebase under MIT license allows the research community to fork and redistribute the extension through alternative channels.

This multi-channel strategy ensures that removal from any single distribution point does not eliminate the extension's availability.

## Decision

Dissipate distributes the browser extension through two primary store channels and supports side-loading as a documented secondary deployment path. No proprietary update server is operated.

**Primary distribution channels:**

| Channel                | Platform                                         | Manifest version                                   | Target users                                                            |
| ---------------------- | ------------------------------------------------ | -------------------------------------------------- | ----------------------------------------------------------------------- |
| Chrome Web Store (CWS) | Chrome, Edge, Brave, all Chromium-based browsers | MV3                                                | General public, institutional users on Chromium browsers                |
| Firefox Add-Ons (AMO)  | Firefox desktop and Android                      | MV3 (primary), MV2 (legacy support while accepted) | Researchers, users in sensitive jurisdictions, Firefox-preferring users |

Firefox is the recommended default for researchers in high-risk jurisdictions and for any user whose threat model includes CWS removal or Chrome-specific policy enforcement.

**Side-loading (secondary deployment):**

Side-loading via Chrome enterprise group policy (`ExtensionInstallForcelist`) and Firefox enterprise policy is documented and supported for organizations — newsrooms, NGOs, universities — that require deployment outside store pipelines. Side-loading documentation is published alongside the extension's open-source repository. Organizations that side-load accept responsibility for their own update cadence; Dissipate publishes release notes and changelogs to support that workflow.

**Update pipeline:**

All code updates ship through CWS and AMO review pipelines using standard extension update mechanisms. No proprietary update server is operated. Selector configurations (JSON data pushed from the server to update platform DOM selectors, per design spec Section 4.5 and ADR-012) are treated as data, not code. They are applied in pre-defined code paths bundled in the extension and do not constitute remote code execution under CWS or AMO policy.

**Review-policy risk mitigations:**

1. **Privacy policy linked in listing**: The CWS and AMO listings link to a publicly accessible privacy policy that explicitly describes what data is collected at each tier, how it is transmitted, how long it is retained, and how it is deleted on request. The policy distinguishes Tier 1 (zero transmission) from Tier 2/3 (pseudonymized observations synced to server).
2. **Data handling disclosure in listing description**: The listing description includes a plain-language summary of data collection tiers sufficient to satisfy CWS data collection disclosure requirements without requiring users to navigate to the privacy policy.
3. **Open-source audit link**: The listing links to the public MIT-licensed source repository. CWS reviewers can audit the extension's complete logic. This is the strongest available rebuttal to allegations of undisclosed data collection.
4. **Host permissions justification**: The `manifest.json` declares host permissions only for the specific platform domains Dissipate supports. The listing description explains why each permission is required. Telegram is listed as optional host permission, reducing install-time friction.
5. **No `'unsafe-eval'` in CSP**: The extension CSP uses `'wasm-unsafe-eval'` (required for SQLite WASM and ONNX Runtime Web) but not `'unsafe-eval'`. This is the minimum required WASM permission and is defensible during review with a brief technical justification. Note: The Nebula cryptographic thresholding protocol (ADR-007) must be implemented in a WASM-compatible form to run within the extension's CSP constraints. If the Brave Research Nebula implementation (brave-experiments/Nebula-CCS2025) is not WASM-compatible when it becomes publicly available, Tier 3 contribution processing must be deferred to the server side, with the extension only handling local aggregation before upload. This is a pre-launch validation requirement for Tier 3.
6. **Passive observation framing** (per ADR-012): Review submissions and public documentation frame the extension as a passive observation assistant — a user-installed tool that helps users understand their own feed — not as a scraping or surveillance tool.

**Removal contingency plan:**

If the extension is removed from CWS:

1. The Firefox AMO version continues to function and auto-update. Users who installed via CWS should be directed to AMO by an in-extension notification served via the existing server-push configuration mechanism.
2. Existing CWS installations stop auto-updating but continue to function. MV3 extensions are not forcibly disabled on removal; they remain installed until the user removes them or the browser flags them as policy violations (a separate, more severe enforcement action).
3. Side-load documentation is elevated in the public repository and in Dissipate's community communication channels. Enterprise and institutional users who need operational continuity should side-load through their IT infrastructure.
4. The open-source MIT license allows the research community, civil society organizations, and academic institutions to redistribute the extension through alternative channels without requiring authorization from Dissipate's primary entity.
5. Legal counsel is engaged immediately, per the incident response plan in ADR-012.

## Consequences

### Positive

- Distributing through CWS and AMO reaches the widest possible audience. CWS is the default extension distribution channel for the dominant browser; AMO covers Firefox, including Firefox Android, extending coverage to mobile in a way desktop Chrome cannot (design spec Section 17.7).
- Store review provides an independent security audit of each extension update. CWS and AMO reviewers check for remote code execution, undisclosed data collection, and malicious behavior. This is materially stronger assurance to users than a self-attestation, and it supports the trust relationship that underpins contributor participation in the data cooperative (ADR-021).
- Multi-channel distribution (CWS + AMO + side-load) ensures that removal from any single channel does not eliminate the extension's availability. The NYU Ad Observer precedent — disabled after a single platform policy action — is not replicable against Dissipate's multi-channel architecture.
- Using store pipelines for updates, rather than a proprietary update server, means Dissipate cannot push unreviewed code to users' browsers. This is a structural trust guarantee that a proprietary update server cannot provide.

### Negative

- Store removal is an existential risk that cannot be eliminated. If both CWS and AMO remove the extension simultaneously — an extreme but not impossible outcome under concerted platform pressure — the primary automated distribution path is gone. Side-loading and open-source redistribution provide fallback continuity but not equivalent reach. This risk cannot be designed away; it is inherent to depending on centralized distribution gatekeepers.
- Store review adds release latency. AMO typically takes one to seven days for review. CWS expedited review is faster but not instantaneous. Urgent selector updates in response to platform DOM changes cannot ship immediately through store update channels. The server-push selector configuration mechanism (ADR-012) is the mitigation for selector urgency — selectors update without an extension release — but any changes requiring updated bundled code must wait for review.
- The CWS data collection disclosure requirements are interpreted inconsistently across reviews and can trigger review delays or listing restrictions even when the privacy posture is substantively compliant. Each submission that touches data collection logic may require reviewer re-education, adding unpredictable friction to the release process.

### Neutral

- Enterprise side-loading is a supported deployment path for organizations that need it, but it requires IT deployment infrastructure — MDM, group policy management, or equivalent — at the organization. Dissipate provides documentation; the operational burden of deploying and maintaining the extension in an enterprise environment belongs to the organization's IT function. This is appropriate: enterprise users who need deployment control are choosing it for reasons that require that control.
- Firefox is the recommended default for researchers in high-risk jurisdictions. This recommendation should be communicated in the extension's onboarding flow and documentation, but it is a guidance choice rather than a technical restriction. Users in lower-risk environments who prefer Chrome face no meaningful functional difference.
- The mobile coverage gap (design spec Section 17.7) is partially addressed by Firefox Android's extension support, but Firefox Android's market share is small relative to Chrome Android and native mobile apps. AMO distribution is not a meaningful solution to the mobile coverage problem; it is a marginal improvement. The mobile coverage gap remains a known architectural limitation.
