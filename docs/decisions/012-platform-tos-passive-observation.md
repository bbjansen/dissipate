# ADR-012: Platform Terms of Service Risk Strategy — Passive Observation with API Response Interception

**Date**: 2026-05-17
**Status**: Accepted
**Deciders**: Dissipate Core Team
**Category**: Legal/Compliance

## Context

Social media platforms including X/Twitter, Reddit, Instagram, Meta, and TikTok prohibit automated scraping in their Terms of Service. Platform enforcement of these terms has materially affected prior research tools:

- **CrowdTangle**: Shut down by Meta in August 2024 after Meta revoked API access.
- **NYU Ad Observer**: Disabled after Apple threatened to remove it from the App Store.
- **Academic Twitter API access**: Effectively terminated following Elon Musk's Twitter acquisition; Botometer and similar tools collapsed as a result.
- **HiQ Labs v. LinkedIn** (9th Circuit, 2022, en banc): The court held that scraping publicly available data did not violate the Computer Fraud and Abuse Act (CFAA), but also did not address ToS breach directly. The case established that platforms cannot use CFAA to block access to public data, but ToS remain civil enforcement instruments.

Dissipate's browser extension reads the DOM of pages the user is actively browsing in their own authenticated browser session, and — on supported browsers — also intercepts API responses that the platform's own JavaScript requests on the user's behalf. Both of these are technically and legally distinct from automated scraping:

- The extension does not authenticate to any platform on behalf of Dissipate.
- The extension does not initiate any platform API request; it observes responses to requests already initiated by the platform's own JavaScript running in the user's tab.
- The extension does not operate faster than the user's natural browsing speed.
- The extension processes data that the platform has already transmitted to the user's browser.

**Research gap and prior art**: A systematic review of prior academic browser extension tools for platform research (ProPublica Ad Collector, NYU Ad Observer, and related work) found that all prior tools relied exclusively on DOM scraping. No prior academic tool used fetch/XHR response interception. The API interception path described in this ADR is a novel technical approach for CIB detection research.

**Why API responses matter for CIB detection**: Rendered DOM provides only what the platform chooses to display. API responses to the platform's own JavaScript contain structurally stable fields that are CIB-relevant and absent from the DOM:

- Stable numeric account identifiers (e.g., Twitter `rest_id`, Instagram `pk`) — essential for cross-session tracking without relying on mutable display names
- Account creation timestamps at full UTC precision (DOM renders year only)
- Hidden engagement metrics: `fast_followers_count`, exact follower/following counts, view counts
- Engagement decomposition signals and algorithmic ranking scores
- Content sensitivity flags and withholding labels

**Browser capability divergence**: Chrome's Manifest V3 `webRequest` API is informational only — the extension background can observe request/response metadata but cannot access response bodies. The only Chrome path to API response bodies is MAIN world script injection (`chrome.scripting.executeScript({ world: 'MAIN' })`), which overrides `window.fetch` in the page's JavaScript environment. Agarwal et al. (CCS 2024) demonstrated that MAIN world fetch wrapping is detectable by host pages through namespace pollution and timing traces, including via `Function.prototype.toString()` inspection.

Firefox MV3 retains blocking `webRequest` and implements `filterResponseData()`, which allows streaming access to API response bodies from the extension background context without any page-world injection, without namespace pollution, and without detectable JS-layer artifacts. Mozilla has explicitly committed to maintaining blocking webRequest in its MV3 implementation. This is architecturally the clean path.

The self-healing CSS selector resilience mechanism (design spec Section 4.5) deserves particular attention: the fact that Dissipate actively maintains selector configurations to adapt to platform DOM changes could be characterized by platforms as evidence of an intent to persist despite platform countermeasures. This characterization must be addressed in the legal strategy.

Tier 1 (local-only) operation is materially different from Tier 2/3: the extension in Tier 1 mode generates zero network traffic to Dissipate servers and is functionally indistinguishable from a user reading and annotating their own feed using a personal browser extension.

## Decision

Dissipate operates as a **passive observation assistant**: the extension observes content the user is already viewing in their own browser session, on their own account, in a way that enhances their personal understanding of their feed. "Passive observation" encompasses both DOM observation and API response interception — both are passive reads of data already delivered to the user's browser. This is legally and technically distinct from automated scraping.

### Data Collection Architecture

Dissipate uses a **Firefox-first hybrid architecture** with three data collection phases, applied when the user is actively browsing (Tier 1 personal use) and governed by the three-tier consent framework established in ADR-010:

**Phase 1 — API response interception (Firefox primary)**

Firefox provides `webRequest.filterResponseData()` in the extension background context. When a platform's own JavaScript issues a fetch/XHR request during the user's browsing session, the background can stream the response body before it reaches the page. This requires no page-world injection, no `fetch` override, and no detectable JS-layer artifact.

The background intercepts responses to recognized platform API endpoints and immediately applies field-level filtering at the point of capture (see Data Minimization below). Only the filtered, pseudonymized record is passed to the processing pipeline; the raw response body is never stored.

**Phase 2 — DOM scraping via MutationObserver (all browsers)**

A content script in the isolated world registers a MutationObserver on the page document (design spec Section 4.1). This captures rendered content: post text hash, displayed username, rendered timestamp, and engagement counts shown on screen. MutationObserver fires in response to user-visible DOM mutations; it cannot and does not exceed the rate of human browsing.

DOM scraping is the primary path for natural-language content (post text) and for browsers where Phase 1 is unavailable. The self-healing CSS selector mechanism (design spec Section 4.5) maintains selector configurations across platform DOM changes.

**Phase 3 — MAIN world fetch wrapper (Chrome, opt-in, progressive enhancement)**

On Chrome, where `filterResponseData()` is unavailable, a MAIN world script injection can override `window.fetch` to intercept API response bodies. This is a progressive enhancement, not the primary data collection path.

If deployed on Chrome, the implementation must include:

- Randomized internal variable naming to reduce namespace fingerprinting surface
- Field-level filtering at the capture point — non-CIB fields are discarded immediately, before any storage or transmission
- Detection-aware fallback: if the platform detects and neutralizes the fetch wrapper (e.g., by calling the native fetch directly), the extension falls back to DOM-only (Phase 2) without error and without re-injecting

Phase 3 is NOT the primary enrichment path for Chrome users. Chrome users receive Phase 2 (DOM) data only unless they explicitly opt in to Phase 3, and Phase 3 is subject to independent legal review before enablement.

### Data Minimization at Capture

Any API response intercepted via Phase 1 or Phase 3 must be filtered at the point of capture, before any downstream processing. The capture filter retains only:

- Stable account identifier (immediately HMAC-pseudonymized; see ADR-010 pseudonymization pipeline)
- Account creation epoch (Unix timestamp)
- Follower count, following count, engagement counts
- Content language code

The capture filter discards immediately and irrecoverably:

- All natural language text (post body, display name, bio) — these are collected from the DOM only after DP processing (Phase 2)
- Profile images and media URLs
- Precise geolocation
- Any field not enumerated in the allowlist above

This field-level filtering at capture is not a post-hoc cleanup step. It is a hard architectural constraint: the raw API response body must never be written to any storage or transmitted to any Dissipate endpoint. The processing pipeline receives only the filtered record.

### Legal Characterization

The legal characterization of the full technical approach rests on five pillars:

**1. User agency as the primary legal protection**

The user is the data subject exercising their own right to understand and annotate their experience of a platform. The extension is a user-installed tool that assists the user in reading their own feed. Courts and regulators have consistently distinguished between user-assisted tools and server-to-server automated data extraction. The user's voluntary installation and active browsing session are the critical distinction.

**2. No platform API access and no automated browsing**

- Dissipate does not use any platform API, developer token, or authentication credential on behalf of Dissipate's servers.
- The extension observes only what the user's browser has already received from the platform — both rendered DOM and API response bodies that the platform's own JavaScript requested.
- The rate of observation is tied to the user's natural browsing activity. The extension does not open tabs, simulate clicks, or automate navigation.

**3. API interception within the passive observation legal posture**

The extension does not initiate any platform API request. Every intercepted response is a response to a request issued by the platform's own JavaScript executing in the user's authenticated session. The user's browser has already received this data; the extension reads a copy of what passed through the browser's network layer.

Under Van Buren v. United States (2021), CFAA liability for unauthorized access requires a "gates-up-or-down" determination. The user is authenticated with a valid session — the gate is up. The extension observes responses already authorized and transmitted to the user's browser. No court has held that in-browser passive observation of responses to requests initiated by the platform's own JavaScript constitutes CFAA unauthorized access.

For user-facing materials and privacy policy framing, the API interception path should be described as "observing your own browsing data" — this is accurate and consistent with the passive observation posture. The extension reads what the platform sends to the user's browser; it does not extract data the platform has not already transmitted to the user.

**4. Tier 1 isolation**

In Tier 1 (local-only) mode, the extension generates zero network traffic to Dissipate servers (design spec Section 2.1, ADR-010). All three phases of data collection operate in Tier 1, but no output leaves the user's device. This mode is indistinguishable from a user reading their feed with a personal bookmarking or annotation extension. Legal exposure in Tier 1 is effectively zero.

By making Tier 1 the default and lowest-friction entry point, Dissipate maximizes the population of users with near-zero legal risk and minimizes the fraction of usage that involves server-side data flows.

**5. Open-source architecture as continuity insurance**

Dissipate's server code is published under AGPL-3.0 (ADR-006). If a platform issues a cease-and-desist or moves to block the extension's distribution, the open-source codebase allows the research community, journalists, and civil society organizations to operate forks independently. Platform enforcement cannot destroy Dissipate's capability; it can at most require the primary legal entity to stand down while community forks continue.

### Selector Resilience Framing

The self-healing selector mechanism (design spec Section 4.5) should be framed as a user-experience maintenance tool: the extension maintains selectors so that users continue to receive the personal-use benefit they opted in for. This is no different from a browser extension maintaining compatibility across browser updates. Server-pushed selector updates are a technical maintenance mechanism, not evidence of adversarial intent.

### Legal Counsel Requirement

Legal counsel review is required before public launch in each major jurisdiction (EU, US, UK, Australia, Canada). The legal risk profile differs materially across jurisdictions based on local interpretations of computer fraud statutes, database rights directives (EU), and platform enforcement precedents. The API interception path (Phases 1 and 3) requires independent legal review in each jurisdiction before those phases are enabled for users in that jurisdiction.

### Incident Response Plan

If a platform issues a cease-and-desist or files a legal action:

1. Assess whether Tier 1 (local-only) operation can continue without risk — it almost certainly can.
2. Disable Tier 2/3 server-side processing for the affected platform pending legal review.
3. Disable the API interception phase (Phase 1 or Phase 3) for the affected platform if the legal theory targets that path specifically.
4. Engage external counsel experienced in internet law and platform ToS enforcement.
5. Assess whether the community fork continuity path is appropriate for the research community.
6. Communicate transparently with users about the status of the affected platform support.

## Consequences

### Positive

- The passive observation framing is legally distinct from the scraping that platform ToS prohibit. User agency — the user's active browsing session on their own account — remains the primary legal protection. API response interception fits within this framing: the extension reads what the platform already sent to the user's browser.
- Van Buren v. United States (2021) "gates-up" framework supports the API interception path. The user is authenticated; the platform's own JavaScript requested the data; the extension observes the response.
- API response interception provides structurally stable, CIB-relevant data fields not available in the rendered DOM: stable numeric account IDs, full-precision creation timestamps, hidden engagement metrics, and algorithmic signals. This substantially enriches the CIB detection signal without increasing legal risk beyond the DOM path.
- Firefox's `filterResponseData()` approach is architecturally clean: no MAIN world injection, no namespace pollution, no detectable JS-layer artifact. Detection risk on Firefox is limited to network-layer heuristics, which are both harder to implement and harder to prove as a legal basis for a ToS claim.
- Tier 1 local-only mode has near-zero legal risk across all three data collection phases: no data flows to Dissipate, no platform API is called, and the extension is indistinguishable from a personal annotation tool.
- HiQ Labs v. LinkedIn (9th Circuit, 2022) established that CFAA cannot be used to block access to publicly available data, which limits the most aggressive legal theory platforms might deploy.
- The open-source architecture provides genuine continuity resilience: platform enforcement cannot eliminate the capability.
- Field-level filtering at capture is both a privacy-by-design measure and a legal risk reduction measure: the extension never holds a full API response, only the minimized record required for CIB analysis.
- This is a novel technical approach; no prior academic CIB tool has used fetch/XHR response interception. This positions Dissipate as a methodological advance in the field.

### Negative

- Legal exposure remains in a grey area. No court has specifically ruled on browser extension-based crowdsourced research tools of this type. Platforms may argue that the self-healing selector mechanism demonstrates an intent to evade countermeasures.
- The Chrome MAIN world fetch wrapper (Phase 3) carries higher detection risk than the Firefox path. Agarwal et al. (CCS 2024) demonstrated that MAIN world fetch wrapping is detectable via `Function.prototype.toString()` and timing analysis. Phase 3 is a progressive enhancement only and must not be the primary Chrome data collection path.
- Platform ToS violations are civil matters, not criminal, but they can result in app store removal (blocking distribution of the extension), injunctive relief, and legal fees. Apple's App Store and the Chrome Web Store both allow removal of extensions that violate platform ToS.
- The legal analysis must be reviewed separately in each major jurisdiction. EU database rights under the Database Directive (96/9/EC) may provide platforms with additional legal theories unavailable in the US. The API interception path requires independent jurisdictional review before enablement.
- Ongoing legal monitoring is required: platform ToS change frequently, and the legal landscape for data research tools is actively evolving.
- Self-healing selectors, while technically defensible, could be cited by a platform's legal team as evidence of adversarial persistence. Internal communications about selector maintenance should frame the purpose as user-experience continuity.
- The Firefox-first architecture means the richest data collection path (Phase 1) is unavailable to Chrome users by default. Chrome's market share dominance means the majority of potential users will operate in Phase 2 (DOM only) mode unless they opt in to Phase 3.

### Neutral

- Dissipate's open-source nature means platforms cannot block the extension without blocking all browser extensions of its type, which would be an extreme step affecting many other legitimate use cases.
- The EU Digital Services Act (DSA) requires very large online platforms to provide data access to vetted researchers (DSA Art. 40). Dissipate's research mission and open-source approach are aligned with DSA intent, which may provide an additional policy argument in EU jurisdictions if a platform attempts to block access.
- Enterprise customers who need legally bulletproof data access should be directed toward platform-licensed API access or DSA-mandated researcher access rather than the browser extension path. The extension is appropriate for individual researchers and civil society organizations; enterprise-scale analysis should where possible use licensed data sources.
- The three-tier consent framework (ADR-010) governs all data collection phases. API interception (Phases 1 and 3) operates only during Tier 1 active browsing; any data submitted to Dissipate servers passes through the same pseudonymization pipeline regardless of whether it originated from DOM scraping or API response interception.
- The data minimization requirement at capture applies uniformly to both Phase 1 and Phase 3. The processing pipeline receives structurally identical minimized records regardless of the collection path, which simplifies downstream privacy analysis and audit.
