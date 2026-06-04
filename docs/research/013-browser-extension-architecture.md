# 013 — Browser Extension Architecture: Manifest V3, Content Scripts & OPFS

**Date**: 2026-05-17
**Status**: Active
**Tags**: `browser-extension`, `manifest-v3`, `content-scripts`, `service-worker`, `OPFS`, `WASM`

---

## Context

The browser extension is Dissipate's primary data collection surface. It runs inside a browser security sandbox with strict resource, persistence, and network constraints. Manifest V3 (MV3) is now mandatory for Chrome (since June 2024) and required for Firefox beginning with Firefox 127+. This document covers MV3 architectural constraints, content script design, service worker lifecycle, OPFS storage, and how these interact with the Dissipate collection pipeline.

## 1. Manifest V3 Architecture Overview

### Key Finding

**MV3 replaces persistent background pages with ephemeral service workers, making in-memory state unreliable. All persistent state must be externalized to storage (OPFS, chrome.storage, IndexedDB).**

Chrome's MV3 migration was enforced starting June 2024, when Chrome stopped accepting MV2 extensions in the Web Store. Firefox adopted MV3 compatibility in Firefox 127 (May 2024) while preserving backward compatibility with some MV2 APIs.

### Core Architectural Components

| Component         | MV3 implementation                                     | MV2 equivalent             | Key constraint                                                  |
| ----------------- | ------------------------------------------------------ | -------------------------- | --------------------------------------------------------------- |
| Background script | Service Worker (ephemeral, terminates after ~30s idle) | Persistent background page | Cannot hold in-memory state; must persist everything to storage |
| Content scripts   | Injected JS + CSS (unchanged)                          | Same                       | Runs in isolated world; no access to page's JS variables        |
| Browser action    | Manifest `action` key                                  | `browser_action`           | Popup HTML lives in extension origin                            |
| Side panel        | `chrome.sidePanel` API (Chrome 116+)                   | Non-existent               | Persistent UI without popup lifecycle                           |
| Permissions       | Host permissions separated from optional permissions   | Combined                   | Tighter permission scoping required                             |
| Network requests  | `declarativeNetRequest` for blocking                   | `webRequest` blocking API  | Content scripts can still fetch; DNR handles request blocking   |
| Message passing   | `chrome.runtime.sendMessage`, long-lived ports         | Same                       | Ports survive service worker restarts only if reconnected       |

### Service Worker Lifecycle Constraints

```
Service Worker states:
    Installing -> Waiting -> Active -> (idle ~30s) -> Terminated

Key behaviors:
- Terminates ~30 seconds after last event
- Woken up by:
    - Browser action clicks
    - Content script messages (chrome.runtime.sendMessage)
    - Alarms (chrome.alarms API)
    - Network events (if declarativeNetRequest match)

Dissipate implications:
- Batch processing queue MUST use chrome.alarms for periodic wake-up
- SQLite Web Worker survives service worker termination (separate Worker thread)
- All queued observations must be persisted to OPFS before the service worker sleeps
- Long-running delta sync to server must use chrome.alarms, not setInterval
```

### MV3 Permission Model

MV3 requires explicitly declaring host permissions. For Dissipate, host permissions are needed only on supported platform domains:

```json
{
  "host_permissions": [
    "https://x.com/*",
    "https://twitter.com/*",
    "https://reddit.com/*",
    "https://www.reddit.com/*",
    "https://www.facebook.com/*",
    "https://www.instagram.com/*",
    "https://www.tiktok.com/*",
    "https://bsky.app/*",
    "https://www.youtube.com/*"
  ],
  "optional_host_permissions": ["https://t.me/*", "https://web.telegram.org/*"]
}
```

Telegram is optional because Telegram Web has limited public feed access; listing it as optional reduces user friction during initial install.

## 2. Content Script Design

### Key Finding

**Content scripts run in an "isolated world" — they can access and modify the DOM but cannot read the page's JavaScript variables, cookies, or local storage. MutationObserver on feed containers is the correct mechanism for dynamic feed detection.**

### Isolation Model

```
Page execution context (Twitter's JS)
    <-> DOM access only (no JS var sharing)
Content script execution context (Dissipate)
    <-> chrome.runtime.sendMessage / port
Service Worker (Dissipate background)
```

Content scripts share the DOM but not the JavaScript heap. This means:

- Cannot intercept XHR/fetch calls made by the page's JS (use declarativeNetRequest or network observer patterns instead)
- Cannot read the page's localStorage (can access the DOM)
- Can read publicly rendered DOM elements — this is the primary collection mechanism

### MutationObserver for Feed Detection

```typescript
// Content script: platform adapter pattern
class TwitterAdapter implements PlatformAdapter {
  private observer: MutationObserver | null = null;

  getFeedObserverConfig(): MutationObserverInit {
    return {
      childList: true,
      subtree: true,
      attributes: false, // Not needed for feed items
    };
  }

  attachObserver(feedContainer: Element): void {
    this.observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
          if (!(node instanceof Element)) continue;
          const obs = this.extractObservation(node);
          if (obs) {
            chrome.runtime.sendMessage({ type: 'OBSERVATION', payload: obs });
          }
        }
      }
    });
    this.observer.observe(feedContainer, this.getFeedObserverConfig());
  }
}
```

### Performance Constraints

Content scripts must not block the page's main thread. Key constraints:

- MutationObserver callbacks run on the main thread — keep extraction logic fast (<5ms per item)
- DOM querying in a tight loop degrades page responsiveness; batch with `requestIdleCallback`
- Avoid synchronous `chrome.storage` reads in content script hot path (use message passing to service worker)
- Heavy processing (embedding computation, ONNX inference) must run in a Web Worker, not the content script or service worker

### Communication Architecture

```
Content Script (main thread, page origin)
    |
    |  chrome.runtime.sendMessage({ type: 'OBSERVATION', payload })
    |  — or —
    |  chrome.runtime.connect() -> port.postMessage()
    v
Service Worker (extension origin, ephemeral)
    |
    |  port.postMessage() to Worker
    v
Processing Web Worker (extension origin, persistent thread)
    |
    |  wa-sqlite SQLite operations
    v
OPFS (Origin Private File System)
```

Long-lived ports (`chrome.runtime.connect()`) are preferred over `sendMessage` for high-frequency observation streams to avoid the per-message overhead.

## 3. Web Workers and SQLite WASM

### Key Finding

**SQLite WASM + OPFS runs inside a dedicated Web Worker, not the service worker. The Web Worker persists across service worker restarts, maintaining the database connection without interruption.**

### Worker Architecture

```
Extension popup / sidebar
    |
    |  postMessage() to SQLite Worker
    v
SQLite Worker (Web Worker, persistent)
    |  wa-sqlite + OPFSCoopSyncVFS
    |
    |  SQL queries (joins, aggregations, window functions)
    v
OPFS database file (sandboxed, up to 1GB+)
```

The SQLite Worker survives service worker restarts. When the service worker is woken by an alarm, it reconnects to the worker via `chrome.runtime.connect()` and issues postMessage commands. This avoids the need to re-open the database on every service worker activation cycle.

### OPFS Access Patterns

OPFS (Origin Private File System) is a sandboxed filesystem API providing high-performance synchronous file access from Web Workers:

- **`OPFSCoopSyncVFS`** (wa-sqlite): synchronous access via Web Locks, stable past 1GB
- **`IDBBatchAtomicVFS`** (wa-sqlite): IndexedDB-backed, degrades past 100MB — avoid for production
- **Official SQLite WASM (`@sqlite.org/sqlite-wasm`)**: uses OPFS access handle pool, fastest for batch operations

For Dissipate:

```typescript
// Initialize SQLite with OPFSCoopSyncVFS
import SQLiteESMFactory from 'wa-sqlite/dist/wa-sqlite.mjs';
import { OPFSCoopSyncVFS } from 'wa-sqlite/src/OPFSCoopSyncVFS.js';

const module = await SQLiteESMFactory();
const vfs = await OPFSCoopSyncVFS.create('dissipate.db', module);
SQLite.vfs_register(vfs, true);
const db = await SQLite.open_v2('dissipate.db');
```

### Browser Compatibility

| Browser      | OPFS support | SQLite WASM                     | SharedArrayBuffer        | Web Locks |
| ------------ | ------------ | ------------------------------- | ------------------------ | --------- |
| Chrome 119+  | Full         | Full (official + wa-sqlite)     | Yes (COOP/COEP required) | Yes       |
| Firefox 111+ | Full         | Full (wa-sqlite)                | Yes                      | Yes       |
| Safari 16.4+ | Full         | Partial (no sync access handle) | No                       | No        |
| Edge 119+    | Full         | Full (Chromium-based)           | Yes                      | Yes       |

Safari lacks synchronous OPFS access handles, requiring an asynchronous fallback. For Dissipate: use IndexedDB as fallback on Safari; OPFS + OPFSCoopSyncVFS on Chrome/Firefox/Edge.

SharedArrayBuffer requires `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` headers. Extension pages are served from the `chrome-extension://` origin, which does not require these headers — SharedArrayBuffer is available unconditionally in extension contexts.

## 4. Manifest V3 Security Considerations

### Content Security Policy

MV3 enforces a strict default CSP for extension pages:

```json
{
  "content_security_policy": {
    "extension_pages": "script-src 'self' 'wasm-unsafe-eval'; object-src 'self';"
  }
}
```

`'wasm-unsafe-eval'` is required for WASM execution (SQLite WASM, ONNX Runtime Web, Transformers.js). Without it, WASM instantiation fails. `'unsafe-eval'` is NOT required and must not be added — it expands the attack surface.

### Extension Store Review Constraints

Google's CWS review (as of 2025-2026) scrutinizes:

- Host permissions: only declare domains you actually need
- `'wasm-unsafe-eval'`: requires justification in listing description
- Remote code loading: prohibited (all scripts must be bundled in the extension)
- Obfuscated code: prohibited (all JS must be human-readable before minification)
- Data collection disclosure: Chrome Web Store requires explicit disclosure of data collected and transmitted

For Dissipate, the remote code prohibition is directly relevant: selector configurations pushed from the server must be treated as data (never as executable code). The server can push JSON selector configs; the extension applies them in pre-defined code paths without dynamic code execution.

### Firefox AMO (Add-On Marketplace)

Firefox's AMO review applies additional constraints:

- Manifest V3 + MV2 are both accepted as of May 2024
- Source code submission required for obfuscated/minified builds
- AMO performs automated security scanning (checks for unsafe dynamic code execution and remote script loading)
- Review timeline: approximately 1-7 days for new submissions

## 5. Transformers.js and ONNX Runtime Web

### Key Finding

**Transformers.js v3 runs sentence-transformer models entirely client-side via ONNX Runtime Web. The `mxbai-embed-xsmall-v1` model (~30MB quantized) generates text embeddings in ~100ms on mainstream hardware without any server call.**

### Model Loading Strategy

Models should be cached in OPFS on first load to avoid re-downloading:

```typescript
import { pipeline } from '@xenova/transformers';

// Models are cached in OPFS automatically by Transformers.js
const embedder = await pipeline(
  'feature-extraction',
  'mixedbread-ai/mxbai-embed-xsmall-v1',
  { quantized: true } // ~30MB quantized vs ~120MB full-precision
);

// Inference
const output = await embedder('This is a test', { pooling: 'mean', normalize: true });
const embedding = Array.from(output.data); // Float32Array -> Array
```

### ONNX Runtime Web in Web Workers

ONNX Runtime Web can run in Web Workers, which is essential since embedding generation must not block the content script or popup:

```typescript
// In Web Worker (onnx-worker.ts)
import * as ort from 'onnxruntime-web';

// Configure WASM backend
ort.env.wasm.numThreads = navigator.hardwareConcurrency ?? 4;
ort.env.wasm.simd = true; // SIMD128 acceleration

const session = await ort.InferenceSession.create('/models/bot-classifier.onnx');
```

SIMD128 (WebAssembly SIMD) is supported in Chrome 91+, Firefox 89+, Safari 16.4+, providing 2-4x speedup over baseline WASM for neural network operations.

### Model Size Budget

Extension storage and memory are constrained. Target model budget for Dissipate:

| Model                   | Size (quantized) | Purpose                  | Inference time    |
| ----------------------- | ---------------- | ------------------------ | ----------------- |
| `mxbai-embed-xsmall-v1` | ~30MB            | Text embedding (384-dim) | ~100ms            |
| Bot classifier MLP      | <5MB             | Bot scoring              | <50ms             |
| Sentiment classifier    | <10MB            | Sentiment label          | <30ms             |
| Total                   | ~45MB            | —                        | ~180ms sequential |

This fits within a comfortable extension footprint. CLIP (visual embedding) at ~100MB+ is marginal; defer to server-side processing.

## 6. Selector Resilience and Remote Updates

### Key Finding

**Platform DOM structures change without notice and cannot be predicted. Dissipate must separate CSS selectors from extension code so they can be updated server-side without requiring a new extension release.**

### Selector Configuration Pattern

```typescript
interface SelectorConfig {
  platform: PlatformType;
  version: number;
  feed_container: string; // CSS selector for the feed scroll container
  post_item: string; // CSS selector for individual posts within feed
  author_id: string; // Attribute or nested selector for author ID
  timestamp: string; // Selector for post timestamp
  like_count: string;
  repost_count: string;
  reply_count: string;
  text_body: string;
  media_container: string;
  // platform-specific additions as needed
}
```

Selectors are stored in the local SQLite database and updated via the delta sync response:

```json
{
  "selector_configs": [{ "platform": "x_twitter", "version": 47, "selectors": {} }],
  "model_updates": [],
  "campaign_alerts": []
}
```

If `selector_configs[platform].version > local_version`, the extension replaces the stored config and calls `validateSelectors()`.

### Selector Validation

```typescript
interface SelectorValidationResult {
  platform: PlatformType;
  selector_version: number;
  feed_found: boolean;
  posts_found_count: number; // 0 = breakage
  fields_matched: Record<string, boolean>;
  first_failure?: string; // First field that failed to match
}
```

The extension reports `SelectorValidationResult` on every sync cycle. Server aggregates results across collectors:

- If >10% of active collectors report `posts_found_count = 0` for a platform — breakage alert
- If any collector reports `first_failure !== null` — warning flag for that field
- Updated selectors are pushed after manual verification against a headless browser test harness

## Sources

- [Chrome Manifest V3 Migration Guide](https://developer.chrome.com/docs/extensions/develop/migrate)
- [Chrome Web Store MV2 Phase-Out](https://developer.chrome.com/blog/resuming-the-transition-to-manifest-v3)
- [Firefox MV3 Support](https://extensionworkshop.com/documentation/develop/manifest-v3-migration-guide/)
- [Chrome Service Worker Lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle)
- [OPFS in Browsers (MDN)](https://developer.mozilla.org/en-US/docs/Web/API/File_System_API/Origin_private_file_system)
- [wa-sqlite OPFSCoopSyncVFS](https://github.com/rhashimoto/wa-sqlite)
- [SQLite WASM Official](https://sqlite.org/wasm/doc/trunk/index.md)
- [Transformers.js v3 (Hugging Face)](https://huggingface.co/blog/transformersjs-v3)
- [ONNX Runtime Web](https://onnxruntime.ai/docs/tutorials/web/)
- [WebAssembly SIMD (MDN)](https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/SIMD)
- [Chrome CSP for Extensions](https://developer.chrome.com/docs/extensions/reference/manifest/content-security-policy)
- [chrome.alarms API](https://developer.chrome.com/docs/extensions/reference/api/alarms)
- [SQLite Persistence on the Web (PowerSync 2026)](https://powersync.com/blog/sqlite-persistence-on-the-web)
- [Notion SQLite WASM Migration](https://www.notion.com/blog/how-we-sped-up-notion-in-the-browser-with-wasm-sqlite)
- [MutationObserver (MDN)](https://developer.mozilla.org/en-US/docs/Web/API/MutationObserver)
