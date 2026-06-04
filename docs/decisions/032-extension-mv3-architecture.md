# ADR-032: Extension MV3 Architecture

**Date**: 2026-05-19
**Status**: Accepted
**Deciders**: Dissipate Core Team
**Category**: Technical

## Context

Dissipate's browser extension is built on Chrome's Manifest V3 (MV3) platform. MV3 imposes specific architectural constraints that differ materially from MV2: the background page is replaced by a service worker with a limited lifecycle (terminated after 30 seconds of inactivity, no persistent state), `XMLHttpRequest` is unavailable (replaced by `fetch`), and persistent storage requires explicit use of `chrome.storage` or Origin Private File System (OPFS).

The extension must support three distinct operating modes (Tiers 1-3 per ADR-010), local SQL queries over a growing observation store, HMAC pseudonymization in a Web Worker (ADR-006), and real-time DOM observation of the X/Twitter feed. Each of these requirements interacts with MV3's constraints in specific ways.

**Local storage**: IndexedDB is the default storage API for extensions, but it lacks SQL query support. Tier 1's local-only mode requires joins, aggregations, and window functions over observation history. wa-sqlite compiled to WASM with OPFS-backed persistence (via `OriginPrivateFileSystemVFS`) provides a full SQLite database inside the extension. Notion's 2024 migration validated this approach for databases exceeding 1 GB. The extension falls back to in-memory SQLite when OPFS is unavailable (Safari, JSDOM test environments).

**Service worker lifecycle**: The MV3 service worker can be terminated at any time after 30 seconds of inactivity. Persistent timers (`setInterval`) do not survive restarts. The extension uses `chrome.alarms` for all periodic tasks (score sync, timeline scrape, upload queue flush) because alarms persist across service worker restarts.

**Content script isolation**: X/Twitter's single-page application modifies the DOM dynamically. Observing tweet content requires a content script that runs in the page context but must not interfere with the page's JavaScript or be detectable by the page. MV3 supports two content script worlds: `ISOLATED` (default, separate JS context) and `MAIN` (shares the page's JS context).

## Decision

### Storage: wa-sqlite via OPFS

Use wa-sqlite (synchronous WASM build, `wa-sqlite.mjs`) with `OriginPrivateFileSystemVFS` for persistent local storage. The SQLite database runs inside a dedicated Web Worker to avoid blocking the service worker or content scripts. All database operations are accessed via message passing to the storage worker.

When OPFS is unavailable, the database falls back to an in-memory VFS. This degrades the experience (data does not persist across sessions) but does not break functionality.

### Service Worker Lifecycle

All periodic operations use `chrome.alarms`:

- Shield score sync: `chrome.alarms.create('shield-score-sync', { periodInMinutes: 15 })`
- Radar timeline scrape: `chrome.alarms.create('radar-scrape', { periodInMinutes: 30 })`
- Upload queue flush: `chrome.alarms.create('upload-flush', { periodInMinutes: 5 })`

The service worker re-initializes in-memory state (shield cache, WebSocket connection) on every wake via the `chrome.runtime.onStartup` and `chrome.alarms.onAlarm` listeners. State that must survive restarts is persisted to `chrome.storage`.

### chrome.storage Split

| Storage area             | Contents                                                                                            | Rationale                                                                      |
| ------------------------ | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `chrome.storage.local`   | Filter rules, notification settings, shield cache, upload queue, HMAC key material, tier preference | Persistent across restarts, no size limit (with `unlimitedStorage` permission) |
| `chrome.storage.session` | JWT access token, WebSocket session state                                                           | Cleared on browser close; sensitive auth material does not persist to disk     |

### Content Script Strategy

The content script injects in the `ISOLATED` world (default) and observes X/Twitter DOM mutations via `MutationObserver`. The observer watches for tweet elements appearing in the timeline DOM. When a tweet element is detected, the content script extracts structured data (account handle, text content, engagement counts, timestamps, URLs, media) from the DOM node and forwards it to the service worker via `chrome.runtime.sendMessage`.

The `MAIN` world injection is reserved for the X API response interceptor (`x-api-parser.ts`), which hooks `fetch` to capture GraphQL API responses (e.g., `TweetDetail`, `UserByScreenName`) before they reach X's application code. This provides structured data that is more reliable than DOM scraping and captures fields not rendered in the DOM.

### MutationObserver Pattern

The MutationObserver configuration watches `document.body` with `{ childList: true, subtree: true }`. A debounced callback (100ms) processes batched mutations, filtering for tweet container elements by CSS selector. This avoids per-mutation overhead on X's highly dynamic DOM while ensuring new tweets are captured within 100ms of render.

## Consequences

### Positive

- wa-sqlite via OPFS provides full SQL capability (joins, aggregations, window functions) locally, enabling Tier 1's standalone analytical mode without any server dependency.
- `chrome.alarms` survives service worker termination, ensuring periodic tasks (score sync, timeline scrape) execute reliably regardless of service worker lifecycle.
- The `chrome.storage` split keeps JWT tokens in session-only storage, reducing the risk of credential theft from extension storage compromise.
- Dual content script strategy (ISOLATED for DOM observation, MAIN for API interception) captures both rendered and API-level data, providing redundancy when either source changes.

### Negative

- wa-sqlite WASM adds approximately 1.5 MB to the extension bundle size. This is acceptable for a desktop extension but contributes to first-install download time.
- MAIN world injection for API interception is more detectable by the host page than ISOLATED world scripts. X could theoretically detect the `fetch` hook. The interception is designed to be minimal and non-blocking to reduce detection surface.
- The MutationObserver on `document.body` with `subtree: true` processes all DOM mutations in the page, not just tweet elements. The debounce and CSS selector filtering mitigate performance impact, but pathological DOM churn could cause dropped observations.

### Neutral

- Firefox support requires a separate manifest (`manifest.firefox.json`) with MV2-compatible background script configuration, since Firefox's MV3 support differs from Chrome's. The application code is shared; only the manifest and build configuration differ.
- The OPFS fallback to in-memory SQLite means that Tier 1 users on Safari (which lacks OPFS in extensions) lose data persistence. This is a known limitation documented in the extension's settings UI.
