# ADR-033: Data Collector Strategy (Playwright)

**Date**: 2026-05-19
**Status**: Accepted
**Deciders**: Dissipate Core Team
**Category**: Technical

## Context

Dissipate requires server-side data collection from X/Twitter beyond what opted-in extension users contribute. Two use cases drive this: (1) Radar network scanning — crawling a user's followers/following graph to identify threats — and (2) timeline collection for accounts or topics not covered by the extension contributor base.

Three approaches exist for server-side X data collection:

**X API (v2)**: The official API provides structured, reliable data. However, API access tiers are expensive at volume (Basic: $100/month for 10K tweets/month; Pro: $5,000/month for 1M tweets/month), rate limits are aggressive (15 requests per 15-minute window for user timeline endpoints on Basic), and full-archive search is restricted to Enterprise tier. For a platform that may need to collect millions of observations per day, the X API's cost model is prohibitive as a primary collection mechanism.

**Direct scraping (HTTP + parsing)**: Sending raw HTTP requests to X's web endpoints and parsing HTML responses. X has invested heavily in anti-scraping measures: obfuscated DOM class names, JavaScript-rendered content, aggressive bot detection via device fingerprinting, and rate limiting by IP. Direct scraping is brittle, easily detected, and produces incomplete data.

**Browser automation (Playwright)**: Launching headless Chromium instances that navigate X as a real browser session. Playwright intercepts the GraphQL API responses that X's single-page application makes to its own backend, capturing structured JSON data (not DOM elements). This provides the same data quality as the official API without the cost or rate limits of API access.

The Playwright approach has operational trade-offs: it is resource-intensive (each Chromium instance consumes ~200MB RAM), requires valid session cookies, and is susceptible to X's anti-automation detection if sessions are not rotated.

## Decision

Use Playwright with headless Chromium as the primary server-side data collector. The collector is implemented as a standalone service (`services/data-collector/`) that consumes scan requests from `q.graph.sync` and publishes results to the ingestion API.

### Collection Strategy: GraphQL Response Interception

The collector does not scrape the DOM. Instead, it attaches a response interceptor to each Playwright page that captures GraphQL API responses (`response` event). X's SPA makes fetch requests to endpoints like `/i/api/graphql/<hash>/TweetDetail`, `/i/api/graphql/<hash>/UserByScreenName`, and `/i/api/graphql/<hash>/Following`. The interceptor filters responses by URL pattern, parses the JSON response body, and extracts structured observation data.

This approach is more reliable than DOM scraping because: (1) the JSON schema of GraphQL responses changes less frequently than DOM class names, (2) the response contains fields not rendered in the DOM (e.g., `views_count`, `bookmark_count`), and (3) parsing JSON is deterministic, whereas DOM parsing depends on render timing and layout.

### Multi-Profile Rotation

The collector maintains a pool of authenticated browser sessions, each backed by a distinct `auth_token` cookie. Sessions are rotated on a configurable schedule to distribute request volume across accounts and reduce the likelihood of any single account being flagged for excessive automated access. Session credentials are stored encrypted and managed outside the collector codebase.

### Fallback Chain

The Radar scan dispatcher (`scan.dispatcher.ts`) implements a fallback chain:

1. **X API first**: If an API key is configured and the request fits within rate limits, use the X API directly. This is faster, cheaper per-request, and produces the most reliable data.
2. **Playwright on failure**: If the X API request fails (rate limit, auth error, insufficient tier), fall back to the Playwright collector by publishing a message to `q.graph.sync`.

This fallback chain ensures the system degrades gracefully when API access is unavailable or exhausted.

### Collection Strategies

The collector supports multiple strategies, each implemented as a separate module:

- `feed.strategy.ts` — collect a user's home timeline
- `timeline.strategy.ts` — collect a specific user's tweets
- `search.strategy.ts` — collect tweets matching a search query
- `thread.strategy.ts` — collect a full thread/conversation
- `graph-sync.strategy.ts` — collect a user's followers/following list

Each strategy receives a Playwright `Page` instance and returns structured observation data.

## Consequences

### Positive

- GraphQL response interception provides structured, typed data equivalent to the official API without per-request cost or aggressive rate limits.
- The fallback chain (X API first, Playwright on failure) optimizes for cost and reliability — the cheaper, faster path is tried first.
- Strategy-based architecture allows adding new collection patterns (e.g., list scraping, space monitoring) without modifying the core collector.

### Negative

- Each Chromium instance consumes approximately 200MB RAM. Running multiple concurrent sessions for high-volume collection requires proportional memory allocation. This is the primary scaling constraint.
- Session cookies are sensitive credentials. Their management, rotation, and storage introduce operational security requirements that a pure-API approach would not have.
- X's anti-automation detection evolves continuously. The collector may require periodic updates to session rotation strategy, browser fingerprint configuration, or navigation patterns to avoid detection.

### Neutral

- The collector is a standalone service with its own lifecycle, separate from the API and analysis pipeline. It can be scaled, deployed, and restarted independently.
- Legal and ToS considerations for automated browser access are addressed in ADR-012 (Platform ToS Passive Observation). The collector operates within the framework established in that decision.
