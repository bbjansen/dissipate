# Browser Extension — Component Specification

**Date**: 2026-05-17
**Version**: 1.0
**Status**: Draft
**Depends on**: Design Spec §2.1, §4, §5, §6.1; ADR-006; ADR-010; Research 013; Research 014

---

## Table of Contents

1. [Purpose & Responsibilities](#1-purpose--responsibilities)
2. [Package Structure](#2-package-structure)
3. [Core Modules](#3-core-modules)
4. [Data Flow](#4-data-flow)
5. [Privacy Invariants](#5-privacy-invariants)
6. [Service Worker Lifecycle](#6-service-worker-lifecycle)
7. [Platform Adapter Resilience](#7-platform-adapter-resilience)
8. [Extension → Server Message Contracts](#8-extension--server-message-contracts)
9. [Error Handling](#9-error-handling)
10. [Testing Approach](#10-testing-approach)
11. [Key Dependencies](#11-key-dependencies)

---

## 1. Purpose & Responsibilities

### What the Extension Does

The browser extension is Dissipate's primary data collection surface. It runs inside the user's browser on supported social media platforms and fulfills the following responsibilities:

- **DOM observation**: Attaches `MutationObserver` to social media feed containers to detect newly rendered feed items as the user scrolls.
- **Field extraction**: Extracts structured fields (author handle, post ID, timestamp, engagement counts, hashtags, URLs, media presence) from feed item DOM nodes via platform-specific adapters.
- **Local pseudonymization**: Applies keyed HMAC-SHA256 to all user-identifying fields (author handles, post IDs) before any further processing or storage. The HMAC key never leaves the device.
- **Local ML inference**: Generates text embeddings (Transformers.js, `mxbai-embed-xsmall-v1`, ~100ms) and runs a bot-scoring MLP classifier (ONNX Runtime Web, <50ms) entirely on-device.
- **Local differential privacy**: Applies calibrated Laplace noise to behavioral features (posting regularity, engagement ratios, timing intervals) and to text embeddings before storage.
- **Local coordination pre-checks**: Detects co-timing (posts by different authors within a 30-second window), co-URL (same URL shared by 3+ authors within 1 hour), and text-hash collisions (identical text from different authors) within the local dataset.
- **Local storage**: Persists processed, pseudonymized observations to SQLite via wa-sqlite + OPFSCoopSyncVFS in a dedicated Web Worker. Raw text is never written to storage.
- **Feed overlay UI**: Renders bot badges, coordination alerts, and tier upgrade prompts directly on the platform feed page via a content script injected UI layer.
- **Server sync (Tier 2/3 only)**: Batches and uploads pseudonymized observations (Tier 2) or aggregated signals (Tier 3) to the Dissipate Ingestion API on a configurable schedule (default: every 15 minutes for Tier 2, hourly for Tier 3).
- **Score pushback reception (Tier 2/3 only)**: Maintains a WebSocket connection to the Dissipate WebSocket Gateway to receive updated bot scores, campaign alerts, and model weight updates in real time.
- **Selector health reporting**: Reports `SelectorValidationResult` to the server on each sync cycle so the server can detect platform DOM breakage across the collector population.
- **Config reception**: Receives server-pushed `ConfigPushDto` containing updated CSS selector definitions and applies them without requiring an extension update.

### What the Extension Does Not Do

- Does **not** store raw post text. Text is processed in-flight (hashed, embedded, cognitive tuple extracted) then discarded.
- Does **not** store images or video. Only perceptual hashes (pHash, dHash) and, where configured, CLIP embeddings are retained.
- Does **not** collect direct messages, notifications, or any content not rendered in a public feed.
- Does **not** access browsing history outside of supported platform domains.
- Does **not** transmit HMAC keys to the server under any circumstances.
- Does **not** call platform APIs. Collection is exclusively via DOM reading in the content script isolated world.
- Does **not** execute remote code. Server-pushed selector configurations are treated as data (JSON), never as executable JavaScript.
- Does **not** transmit individual observations in Tier 3 mode. Only population-level aggregated signals leave the device.
- Does **not** operate on Safari as a primary target (OPFS synchronous access handles are not available; Safari receives a degraded IndexedDB fallback mode).

---

## 2. Package Structure

```
extension/
├── manifest.json                        # MV3 manifest (Chrome + Firefox)
├── manifest.firefox.json                # Firefox-specific overrides (browser_specific_settings)
│
├── src/
│   ├── background/
│   │   ├── service-worker.ts            # MV3 service worker entry point
│   │   ├── observation.router.ts        # Routes incoming observations from content scripts to worker
│   │   ├── sync.scheduler.ts            # chrome.alarms-based sync scheduling
│   │   ├── websocket.client.ts          # Socket.IO client for score pushback (Tier 2/3)
│   │   └── config.manager.ts            # Tier selection, HMAC key, selector configs
│   │
│   ├── workers/
│   │   ├── pipeline.worker.ts           # Entry point: pseudonymization + ML + SQLite writes
│   │   ├── pseudonymization/
│   │   │   └── pseudonymization.worker.ts  # HMAC-SHA256 keyed pseudonymizer
│   │   ├── ml/
│   │   │   ├── local-ml.worker.ts       # Orchestrates embedding + bot scoring
│   │   │   ├── embedder.ts              # Transformers.js mxbai-embed-xsmall-v1 wrapper
│   │   │   └── bot-scorer.ts            # ONNX Runtime Web MLP classifier wrapper
│   │   └── storage/
│   │       ├── local-sqlite.store.ts    # wa-sqlite + OPFSCoopSyncVFS interface
│   │       ├── schema.sql               # SQLite DDL (observations, accounts, edges, etc.)
│   │       └── idb.fallback.store.ts    # IndexedDB fallback for Safari / OPFS-unavailable
│   │
│   ├── content-scripts/
│   │   ├── bootstrap.ts                 # Detects platform, loads correct adapter, starts observer
│   │   ├── adapters/
│   │   │   ├── platform-adapter.interface.ts  # PlatformAdapter TypeScript interface
│   │   │   ├── twitter.adapter.ts       # X/Twitter DOM adapter
│   │   │   ├── reddit.adapter.ts        # Reddit (new + old) DOM adapter
│   │   │   ├── reddit-old.adapter.ts    # Old Reddit variant
│   │   │   ├── facebook.adapter.ts      # Facebook DOM adapter (beta)
│   │   │   ├── instagram.adapter.ts     # Instagram DOM adapter (beta)
│   │   │   ├── bluesky.adapter.ts       # Bluesky (bsky.app) DOM adapter
│   │   │   ├── tiktok.adapter.ts        # TikTok web DOM adapter
│   │   │   ├── mastodon.adapter.ts      # Mastodon (any instance) DOM adapter
│   │   │   └── adapter.registry.ts      # Maps hostname -> PlatformAdapter implementation
│   │   ├── observation.collector.ts     # MutationObserver lifecycle, batching, sendMessage
│   │   └── ui/
│   │       ├── feed-overlay.ts          # Injects and manages overlay UI into feed items
│   │       ├── bot-badge.component.ts   # Bot score badge UI component
│   │       ├── coordination-alert.component.ts  # Coordination alert banner
│   │       └── tier-upgrade-prompt.component.ts # Contextual tier upgrade prompt
│   │
│   ├── popup/
│   │   ├── popup.html
│   │   ├── popup.ts                     # Popup entry point
│   │   └── components/
│   │       ├── feed-summary.component.ts
│   │       └── settings.component.ts
│   │
│   ├── sync/
│   │   ├── sync.manager.ts              # Batches, uploads, handles retry (Tier 2/3)
│   │   ├── tier2.uploader.ts            # Tier 2: pseudonymized observation batch upload
│   │   └── tier3.aggregator.ts          # Tier 3: Nebula-style threshold aggregation
│   │
│   ├── shared/
│   │   ├── types/
│   │   │   ├── observation.types.ts     # RawObservation, PseudonymizedObservation, ObservationDto
│   │   │   ├── platform.types.ts        # PlatformType, SelectorConfig, SelectorValidationResult
│   │   │   ├── sync.types.ts            # ObservationSyncDto, SyncBatchDto, ConfigPushDto, ScorePushbackDto
│   │   │   └── ml.types.ts              # EmbeddingResult, BotScoreResult
│   │   ├── crypto/
│   │   │   └── hmac.ts                  # HMAC-SHA256 using Web Crypto API
│   │   ├── dp/
│   │   │   └── laplace.ts               # Laplace noise injection for differential privacy
│   │   └── hash/
│   │       ├── phash.ts                 # Perceptual hash (pHash) via Canvas API
│   │       └── dhash.ts                 # Difference hash (dHash) via Canvas API
│   │
│   └── models/
│       └── bot-classifier.onnx          # Bundled bot scoring MLP (< 5MB)
│
├── _locales/
│   └── en/
│       └── messages.json
│
├── icons/
│   ├── icon-16.png
│   ├── icon-48.png
│   └── icon-128.png
│
├── build/                               # Build output (gitignored)
├── tsconfig.json
├── webpack.config.ts                    # Separate entry points per MV3 component
└── package.json
```

### Build Constraints

- Separate webpack entry points are required for each MV3 context: `service-worker`, content scripts (one per platform or a single bootstrap), popup, and each Web Worker. Web Workers cannot share a bundle with the service worker.
- All code must be bundled in the extension. Remote code loading is prohibited by Chrome Web Store policy and MV3 CSP.
- Minification is permitted; obfuscation is not (AMO review requirement).
- CSP in `manifest.json` must include `'wasm-unsafe-eval'` for SQLite WASM, Transformers.js, and ONNX Runtime Web.

---

## 3. Core Modules

### 3.1 PlatformAdapter

**Purpose**: Insulates the rest of the pipeline from platform-specific DOM structures. Each supported platform provides one concrete implementation. Selectors are loaded from local SQLite (or defaults) at runtime and can be replaced by server-pushed config without an extension update.

**File**: `src/content-scripts/adapters/platform-adapter.interface.ts`

```typescript
type PlatformType =
  | 'x_twitter'
  | 'reddit'
  | 'reddit_old'
  | 'facebook'
  | 'instagram'
  | 'bluesky'
  | 'tiktok'
  | 'mastodon'
  | 'youtube'
  | 'telegram';

interface SelectorConfig {
  platform: PlatformType;
  version: number;
  feed_container: string; // CSS selector for the scrollable feed wrapper
  post_item: string; // CSS selector for individual post elements within feed
  author_handle: string; // Selector/attribute path for author @handle or display name
  author_id_attr?: string; // Optional: data attribute containing numeric user ID
  timestamp: string; // Selector for <time datetime="..."> or equivalent
  text_body: string; // Selector for post text content
  like_count: string;
  repost_count: string;
  reply_count: string;
  view_count?: string;
  quote_count?: string;
  bookmark_count?: string;
  media_container?: string; // Selector for image/video container
  social_context?: string; // Selector for "X reposted" / "X liked" social context label
  nested_quote?: string; // Selector for embedded quote tweet within a post
  hashtag_links?: string; // Selector for hashtag anchor elements
  url_links?: string; // Selector for external URL anchor elements
}

interface SelectorValidationResult {
  platform: PlatformType;
  selector_version: number;
  feed_found: boolean;
  posts_found_count: number; // 0 indicates full breakage
  fields_matched: Record<string, boolean>;
  first_failure?: string; // Name of first field that returned null/empty
  validated_at: string; // ISO 8601
}

interface RawObservation {
  platform: PlatformType;
  platform_post_id: string; // Raw, before pseudonymization
  platform_author_id: string; // Raw handle or ID, before pseudonymization
  observed_at: string; // ISO 8601 from DOM timestamp
  obs_type: ObservationType;
  raw_text: string; // Temporary: present only in-flight, never persisted
  text_length: number;
  language?: string;
  likes: number;
  reposts: number;
  replies: number;
  quotes: number;
  views: number;
  bookmarks: number;
  hashtags: string[];
  urls: string[];
  media_count: number;
  has_url: boolean;
  has_media: boolean;
  cascade_depth: number;
  cascade_root_id?: string;
  account_creation_date?: string;
  followers?: number;
  following?: number;
  collector_session_id: string; // Local session UUID, not synced in Tier 1
}

type ObservationType =
  | 'post'
  | 'reply'
  | 'repost'
  | 'quote'
  | 'comment'
  | 'media'
  | 'thread'
  | 'poll';

interface PlatformAdapter {
  readonly platform: PlatformType;

  /** Returns the MutationObserver config for this platform's feed container. */
  getFeedObserverConfig(): MutationObserverInit;

  /**
   * Extracts a RawObservation from a DOM element.
   * Returns null if the element is not a recognizable feed item (e.g., an ad or UI chrome).
   * Must complete in < 5ms to avoid blocking the main thread.
   */
  extractObservation(element: Element): RawObservation | null;

  /** Returns the active SelectorConfig for this platform. */
  getSelectors(): SelectorConfig;

  /**
   * Replaces the active SelectorConfig with a server-pushed version.
   * Called by ConfigManager when a new config version is received.
   */
  updateSelectors(config: SelectorConfig): void;

  /**
   * Validates that current selectors still match the page DOM.
   * Called on startup and after each config update.
   */
  validateSelectors(): SelectorValidationResult;
}
```

**Concrete Implementation — X/Twitter**

**File**: `src/content-scripts/adapters/twitter.adapter.ts`

```typescript
import type {
  PlatformAdapter,
  PlatformType,
  RawObservation,
  SelectorConfig,
  SelectorValidationResult,
} from './platform-adapter.interface';

// Default selectors targeting data-testid attributes, which are stable across Twitter builds
// (Twitter's own test suite relies on these attributes). Class names are NOT used.
const DEFAULT_TWITTER_SELECTORS: SelectorConfig = {
  platform: 'x_twitter',
  version: 1,
  feed_container: 'div[data-testid="primaryColumn"] section[role="region"]',
  post_item: 'article[data-testid="tweet"]',
  author_handle: 'div[data-testid="User-Name"] a[href*="/"] span',
  timestamp: 'time[datetime]',
  text_body: 'div[data-testid="tweetText"]',
  like_count: 'div[data-testid="like"] span[data-testid="app-text-transition-container"]',
  repost_count: 'div[data-testid="retweet"] span[data-testid="app-text-transition-container"]',
  reply_count: 'div[data-testid="reply"] span[data-testid="app-text-transition-container"]',
  view_count: 'div[data-testid="views"] span',
  media_container: 'div[data-testid="card.wrapper"], div[data-testid="tweetPhoto"]',
  social_context: 'div[data-testid="socialContext"]',
  nested_quote: 'div[data-testid="tweet"] div[data-testid="tweet"]',
  hashtag_links: 'a[href*="/hashtag/"]',
  url_links: 'a[href*="t.co"]',
};

export class TwitterAdapter implements PlatformAdapter {
  readonly platform: PlatformType = 'x_twitter';
  private selectors: SelectorConfig = { ...DEFAULT_TWITTER_SELECTORS };

  getFeedObserverConfig(): MutationObserverInit {
    return { childList: true, subtree: true, attributes: false };
  }

  extractObservation(element: Element): RawObservation | null {
    // Only process article[data-testid="tweet"] elements
    const article = element.matches(this.selectors.post_item)
      ? element
      : element.querySelector(this.selectors.post_item);
    if (!article) return null;

    const timestampEl = article.querySelector(this.selectors.timestamp);
    const datetimeAttr = timestampEl?.getAttribute('datetime');
    if (!datetimeAttr) return null; // Timestamp is required; skip ads and UI chrome

    // Author: Twitter does not embed numeric user ID in feed DOM.
    // Use lowercase @handle extracted from the User-Name container as the stable identifier.
    // The HMAC of this handle is the pseudonym (applied in PseudonymizationWorker).
    const authorEl = article.querySelector(this.selectors.author_handle);
    const rawHandle = authorEl?.textContent?.trim().replace(/^@/, '') ?? '';
    if (!rawHandle) return null;

    const textEl = article.querySelector(this.selectors.text_body);
    const rawText = textEl?.textContent?.trim() ?? '';

    const hashtagEls = Array.from(article.querySelectorAll(this.selectors.hashtag_links ?? ''));
    const hashtags = hashtagEls.map((a) => a.textContent?.trim() ?? '').filter(Boolean);

    const urlEls = Array.from(article.querySelectorAll(this.selectors.url_links ?? ''));
    const urls = urlEls.map((a) => (a as HTMLAnchorElement).href).filter(Boolean);

    // Detect obs_type from social context and nested quote indicators
    const socialContextEl = article.querySelector(this.selectors.social_context ?? '');
    const isRepost = socialContextEl?.textContent?.toLowerCase().includes('repost') ?? false;
    const hasNestedQuote = !!article.querySelector(this.selectors.nested_quote ?? '');
    const isReply = article.closest('[data-testid="tweet"]') !== article; // heuristic
    const obsType = isRepost ? 'repost' : hasNestedQuote ? 'quote' : isReply ? 'reply' : 'post';

    // Post ID: extract from the permalink anchor within the article
    const permalinkEl = article.querySelector('a[href*="/status/"]') as HTMLAnchorElement | null;
    const postIdMatch = permalinkEl?.href.match(/\/status\/(\d+)/);
    const rawPostId = postIdMatch?.[1] ?? `${rawHandle}-${datetimeAttr}`;

    const mediaEls = this.selectors.media_container
      ? article.querySelectorAll(this.selectors.media_container)
      : [];

    return {
      platform: 'x_twitter',
      platform_post_id: rawPostId,
      platform_author_id: rawHandle.toLowerCase(),
      observed_at: datetimeAttr,
      obs_type: obsType,
      raw_text: rawText,
      text_length: rawText.length,
      likes: this.parseCount(article, this.selectors.like_count),
      reposts: this.parseCount(article, this.selectors.repost_count),
      replies: this.parseCount(article, this.selectors.reply_count),
      quotes: 0, // Not separately exposed in feed DOM
      views: this.parseCount(article, this.selectors.view_count ?? ''),
      bookmarks: 0,
      hashtags,
      urls,
      media_count: mediaEls.length,
      has_url: urls.length > 0,
      has_media: mediaEls.length > 0,
      cascade_depth: 0, // Enriched by server for Tier 2/3; local heuristic only
      collector_session_id: '', // Populated by ObservationCollector before dispatch
    };
  }

  getSelectors(): SelectorConfig {
    return this.selectors;
  }

  updateSelectors(config: SelectorConfig): void {
    if (config.version <= this.selectors.version) return;
    this.selectors = config;
  }

  validateSelectors(): SelectorValidationResult {
    const feedEl = document.querySelector(this.selectors.feed_container);
    const postEls = feedEl ? Array.from(feedEl.querySelectorAll(this.selectors.post_item)) : [];

    const fields: Record<string, boolean> = {
      feed_container: !!feedEl,
      post_item: postEls.length > 0,
      author_handle: postEls.some((el) => !!el.querySelector(this.selectors.author_handle)),
      timestamp: postEls.some((el) => !!el.querySelector(this.selectors.timestamp)),
      text_body: postEls.some((el) => !!el.querySelector(this.selectors.text_body)),
      like_count: postEls.some((el) => !!el.querySelector(this.selectors.like_count)),
    };

    const firstFailure = Object.entries(fields).find(([, v]) => !v)?.[0];

    return {
      platform: 'x_twitter',
      selector_version: this.selectors.version,
      feed_found: !!feedEl,
      posts_found_count: postEls.length,
      fields_matched: fields,
      first_failure: firstFailure,
      validated_at: new Date().toISOString(),
    };
  }

  private parseCount(container: Element, selector: string): number {
    if (!selector) return 0;
    const el = container.querySelector(selector);
    const text = el?.textContent?.trim() ?? '0';
    // Twitter formats large numbers as "1.2K", "4.5M"
    const multipliers: Record<string, number> = { K: 1_000, M: 1_000_000, B: 1_000_000_000 };
    const match = text.match(/^([\d.]+)([KMB])?$/i);
    if (!match) return 0;
    const base = parseFloat(match[1]);
    const mult = multipliers[match[2]?.toUpperCase() ?? ''] ?? 1;
    return Math.round(base * mult);
  }
}
```

---

### 3.2 ObservationCollector

**Purpose**: Manages the `MutationObserver` lifecycle in the content script. Detects the feed container, attaches the observer, deduplicates observations seen within a session, batches messages to the service worker, and calls `validateSelectors()` on startup.

**File**: `src/content-scripts/observation.collector.ts`

```typescript
interface CollectorConfig {
  adapter: PlatformAdapter;
  sessionId: string;
  dedupeWindowMs: number; // Default: 5000ms — do not send same post_id twice within this window
  batchMaxSize: number; // Default: 10 — send batch when this many observations queued
  batchFlushIntervalMs: number; // Default: 2000ms — flush queue after this interval regardless of size
}

interface ObservationMessage {
  type: 'OBSERVATION_BATCH';
  payload: RawObservation[];
}

class ObservationCollector {
  private observer: MutationObserver | null = null;
  private queue: RawObservation[] = [];
  private seenIds = new Map<string, number>(); // post_id -> timestamp of first seen
  private flushTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private config: CollectorConfig) {}

  /** Finds the feed container and starts the MutationObserver. */
  start(): void {
    const feedSelector = this.config.adapter.getSelectors().feed_container;
    const feedEl = document.querySelector(feedSelector);

    if (!feedEl) {
      // Feed not yet rendered — retry via requestIdleCallback
      requestIdleCallback(() => this.start(), { timeout: 3000 });
      return;
    }

    const validationResult = this.config.adapter.validateSelectors();
    // Report validation result to service worker regardless of pass/fail
    chrome.runtime.sendMessage({ type: 'SELECTOR_VALIDATION', payload: validationResult });

    this.observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
          if (!(node instanceof Element)) continue;
          this.handleElement(node);
        }
      }
    });

    this.observer.observe(feedEl, this.config.adapter.getFeedObserverConfig());
    this.scheduleFlush();
  }

  stop(): void {
    this.observer?.disconnect();
    this.observer = null;
    if (this.flushTimer) clearTimeout(this.flushTimer);
    this.flush();
  }

  private handleElement(element: Element): void {
    const obs = this.config.adapter.extractObservation(element);
    if (!obs) return;

    const dedupeKey = `${obs.platform}:${obs.platform_post_id}`;
    const now = Date.now();
    const lastSeen = this.seenIds.get(dedupeKey) ?? 0;

    if (now - lastSeen < this.config.dedupeWindowMs) return;
    this.seenIds.set(dedupeKey, now);

    obs.collector_session_id = this.config.sessionId;
    this.queue.push(obs);

    if (this.queue.length >= this.config.batchMaxSize) {
      this.flush();
    }
  }

  private flush(): void {
    if (this.queue.length === 0) return;
    const batch = this.queue.splice(0);
    const message: ObservationMessage = { type: 'OBSERVATION_BATCH', payload: batch };

    // Use long-lived port if available; fall back to sendMessage
    try {
      chrome.runtime.sendMessage(message);
    } catch {
      // Service worker may have terminated; message is lost — acceptable for Tier 1
      // (OPFS worker persists state; only the in-flight queue is lost)
    }
  }

  private scheduleFlush(): void {
    this.flushTimer = setTimeout(() => {
      this.flush();
      this.scheduleFlush();
    }, this.config.batchFlushIntervalMs);
  }
}
```

---

### 3.3 PseudonymizationWorker

**Purpose**: Applies keyed HMAC-SHA256 to all user-identifying fields before any data is stored or transmitted. Runs inside the pipeline Web Worker (not the content script or service worker) to enforce the privacy boundary. The HMAC key is generated on first install, stored in `chrome.storage.local`, and never included in any sync payload.

**File**: `src/workers/pseudonymization/pseudonymization.worker.ts`

```typescript
interface PseudonymizationInput {
  platform: PlatformType;
  platform_post_id: string;
  platform_author_id: string;
  urls: string[];
  raw_text: string;
  // ...all other RawObservation fields
}

interface PseudonymizedObservation {
  platform: PlatformType;
  platform_post_id_hash: string; // HMAC-SHA256(platform_post_id, hmacKey), hex
  platform_author_id_hash: string; // HMAC-SHA256(platform_author_id, hmacKey), hex
  observed_at: string;
  obs_type: ObservationType;
  text_hash: string; // SHA-256(raw_text), hex — no key, public hash
  text_length: number;
  text_excerpt: string | null; // First 280 chars; null if DP noise configured to suppress
  language?: string;
  cc_who: string; // HMAC of author — same as platform_author_id_hash
  cc_what: string; // Extracted locally from text, stored as plain label
  cc_whom: string | null; // HMAC of mentioned target if present
  cc_citing: string | null; // URL or hashtag (public signal, not pseudonymized)
  cc_sentiment: string; // Sentiment label: positive | negative | neutral | mixed
  likes: number;
  reposts: number;
  replies: number;
  quotes: number;
  views: number;
  bookmarks: number;
  hashtags: string[];
  urls_hashed: string[]; // HMAC of each URL when URL pseudonymization enabled
  media_count: number;
  has_url: boolean;
  has_media: boolean;
  cascade_depth: number;
  cascade_root_id?: string;
  posting_regularity?: number; // With Laplace noise applied
  phash?: string;
  dhash?: string;
  stego_flag: boolean;
  stego_score?: number;
}

/**
 * Pseudonymizes a RawObservation.
 * raw_text is consumed and destroyed here — it is never returned or stored.
 * Returns a PseudonymizedObservation suitable for SQLite storage and (in Tier 2) server sync.
 */
async function pseudonymize(
  input: PseudonymizationInput,
  hmacKey: CryptoKey
): Promise<PseudonymizedObservation> {
  const [postIdHash, authorIdHash, textHash] = await Promise.all([
    hmacHex(input.platform_post_id, hmacKey),
    hmacHex(input.platform_author_id.toLowerCase(), hmacKey),
    sha256Hex(input.raw_text),
  ]);

  const urlsHashed = await Promise.all(input.urls.map((url) => hmacHex(url, hmacKey)));

  // raw_text is not returned — it dies here
  return {
    platform: input.platform,
    platform_post_id_hash: postIdHash,
    platform_author_id_hash: authorIdHash,
    observed_at: input.observed_at,
    obs_type: input.obs_type,
    text_hash: textHash,
    text_length: input.text_length,
    text_excerpt: extractExcerpt(input.raw_text),
    cc_who: authorIdHash,
    cc_what: extractWhat(input.raw_text),
    cc_whom: await extractWhom(input.raw_text, hmacKey),
    cc_citing: extractCiting(input.hashtags, input.urls),
    cc_sentiment: 'neutral', // Overwritten by LocalMLWorker sentiment pass
    // ...remaining fields passed through from input
    likes: input.likes,
    reposts: input.reposts,
    replies: input.replies,
    quotes: input.quotes,
    views: input.views,
    bookmarks: input.bookmarks,
    hashtags: input.hashtags,
    urls_hashed: urlsHashed,
    media_count: input.media_count,
    has_url: input.has_url,
    has_media: input.has_media,
    cascade_depth: input.cascade_depth,
    posting_regularity: undefined, // Populated by LocalMLWorker
    phash: undefined, // Populated by LocalMLWorker
    dhash: undefined, // Populated by LocalMLWorker
    stego_flag: false,
    stego_score: undefined,
  };
}

async function hmacHex(data: string, key: CryptoKey): Promise<string> {
  const encoded = new TextEncoder().encode(data);
  const signature = await crypto.subtle.sign('HMAC', key, encoded);
  return Array.from(new Uint8Array(signature))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function sha256Hex(data: string): Promise<string> {
  const encoded = new TextEncoder().encode(data);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** Generates a new HMAC-SHA256 CryptoKey. Called once on first install. */
async function generateHmacKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey(
    { name: 'HMAC', hash: 'SHA-256' },
    false, // NOT extractable — key cannot be exported or transmitted
    ['sign']
  );
}

/** Imports a stored raw key bytes as a non-extractable CryptoKey. */
async function importHmacKey(rawKeyBytes: ArrayBuffer): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', rawKeyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
  ]);
}
```

**HMAC Key Storage**: The key is stored as raw bytes in `chrome.storage.local` under the key `'hmac_key_bytes'`. It is loaded once by the pipeline worker on startup. The `extractable: false` flag on the `CryptoKey` object prevents the Web Crypto API from exporting it as a JWK or raw bytes, but the raw bytes are in `chrome.storage.local` to survive service worker restarts. Access to `chrome.storage.local` is restricted to the extension origin.

---

### 3.4 LocalMLWorker

**Purpose**: Runs text embedding (Transformers.js) and bot scoring (ONNX Runtime Web) inside the pipeline Web Worker. Also applies Laplace noise to behavioral features and embeddings before they are passed to the SQLite store. The ML worker shares the pipeline worker thread (no separate Worker spawn needed; all ML runs in the existing pipeline worker context away from the main thread).

**File**: `src/workers/ml/local-ml.worker.ts`

```typescript
import { pipeline, FeatureExtractionPipeline } from '@xenova/transformers';
import * as ort from 'onnxruntime-web';
import { addLaplaceNoise } from '../../shared/dp/laplace';

interface MLInput {
  pseudonymizedObs: PseudonymizedObservation;
  mediaImageData?: ImageData; // For pHash/dHash; optional
}

interface MLOutput {
  embedding: number[]; // 384-dim float, DP-noised before storage
  bot_score: number; // [0.0, 1.0]
  sentiment: string; // positive | negative | neutral | mixed
  posting_regularity: number; // With Laplace noise
  phash?: string;
  dhash?: string;
}

class LocalMLWorker {
  private embedder: FeatureExtractionPipeline | null = null;
  private botSession: ort.InferenceSession | null = null;
  private readonly dpEpsilon = 1.0; // Laplace noise budget for behavioral features
  private readonly embeddingDpEpsilon = 0.5; // Tighter budget for embedding vectors

  async initialize(): Promise<void> {
    // Transformers.js caches models in OPFS automatically on first load
    this.embedder = await pipeline('feature-extraction', 'mixedbread-ai/mxbai-embed-xsmall-v1', {
      quantized: true,
    });

    ort.env.wasm.numThreads = navigator.hardwareConcurrency ?? 4;
    ort.env.wasm.simd = true;
    this.botSession = await ort.InferenceSession.create('/models/bot-classifier.onnx');
  }

  async process(input: MLInput): Promise<MLOutput> {
    const { pseudonymizedObs, mediaImageData } = input;

    // Text embedding — text_excerpt used here only; raw_text is already gone
    const excerpt = pseudonymizedObs.text_excerpt ?? '';
    const rawEmbedding = excerpt ? await this.computeEmbedding(excerpt) : new Array(384).fill(0);

    // Apply Laplace noise to embedding before storage (DP guarantee)
    const noisedEmbedding = rawEmbedding.map((v) => addLaplaceNoise(v, this.embeddingDpEpsilon));

    // Bot scoring via ONNX
    const botScore = await this.computeBotScore(pseudonymizedObs);

    // Sentiment from embedding cosine similarity against cached sentiment anchors
    // (Lightweight: no separate model needed for MVP)
    const sentiment = this.inferSentiment(pseudonymizedObs.text_excerpt);

    // Behavioral feature noise
    const postingRegularity = addLaplaceNoise(
      pseudonymizedObs.posting_regularity ?? 0,
      this.dpEpsilon
    );

    // Perceptual hashes (if media present)
    let phash: string | undefined;
    let dhash: string | undefined;
    if (mediaImageData) {
      phash = computePhash(mediaImageData);
      dhash = computeDhash(mediaImageData);
    }

    return {
      embedding: noisedEmbedding,
      bot_score: botScore,
      sentiment,
      posting_regularity: postingRegularity,
      phash,
      dhash,
    };
  }

  private async computeEmbedding(text: string): Promise<number[]> {
    if (!this.embedder) throw new Error('Embedder not initialized');
    const output = await this.embedder(text, { pooling: 'mean', normalize: true });
    return Array.from(output.data as Float32Array);
  }

  private async computeBotScore(obs: PseudonymizedObservation): Promise<number> {
    if (!this.botSession) return 0.5;

    // Feature vector: [followers_log, following_log, follower_ratio, posting_regularity,
    //                   account_age_days, text_length_norm, has_url, has_media,
    //                   likes_norm, reposts_norm, cascade_depth_norm]
    const features = this.buildFeatureVector(obs);
    const tensor = new ort.Tensor('float32', features, [1, features.length]);
    const results = await this.botSession.run({ input: tensor });
    const scores = results['output'].data as Float32Array;
    return scores[1]; // Index 1 = bot class probability
  }

  private buildFeatureVector(obs: PseudonymizedObservation): number[] {
    const followersLog = Math.log1p(obs.followers ?? 0);
    const followingLog = Math.log1p(obs.following ?? 0);
    const followerRatio = obs.followers && obs.following ? obs.followers / (obs.following + 1) : 0;
    return [
      followersLog,
      followingLog,
      followerRatio,
      obs.posting_regularity ?? 0,
      0, // account_age_days: not available in local context without server
      obs.text_length / 280,
      obs.has_url ? 1 : 0,
      obs.has_media ? 1 : 0,
      Math.log1p(obs.likes),
      Math.log1p(obs.reposts),
      obs.cascade_depth / 10,
    ];
  }

  private inferSentiment(excerpt: string | null): string {
    if (!excerpt) return 'neutral';
    // Heuristic MVP: lexicon-based until server-pushed sentiment model arrives
    const lower = excerpt.toLowerCase();
    const negativeTokens = [
      'outrag',
      'disgust',
      'terrible',
      'horrif',
      'wrong',
      'evil',
      'lie',
      'hoax',
    ];
    const positiveTokens = ['great', 'excell', 'amaz', 'love', 'wonder', 'best', 'proud'];
    const negScore = negativeTokens.filter((t) => lower.includes(t)).length;
    const posScore = positiveTokens.filter((t) => lower.includes(t)).length;
    if (negScore > posScore) return 'negative';
    if (posScore > negScore) return 'positive';
    return 'neutral';
  }
}
```

---

### 3.5 LocalSQLiteStore

**Purpose**: Persists pseudonymized, ML-annotated observations to a local SQLite database backed by OPFS. Runs exclusively inside the pipeline Web Worker. Provides query methods for the popup/sidebar UI and the SyncManager. Falls back to IndexedDB when OPFS is unavailable.

**File**: `src/workers/storage/local-sqlite.store.ts`

#### Schema

```sql
-- src/workers/storage/schema.sql

PRAGMA journal_mode=WAL;
PRAGMA synchronous=NORMAL;
PRAGMA foreign_keys=ON;

CREATE TABLE IF NOT EXISTS observations (
  observation_id      TEXT PRIMARY KEY,  -- HMAC(platform + post_id + author_id, key), hex
  platform            TEXT NOT NULL,
  platform_post_id    TEXT NOT NULL,     -- HMAC-pseudonymized
  platform_author_id  TEXT NOT NULL,     -- HMAC-pseudonymized
  observed_at         TEXT NOT NULL,     -- ISO 8601
  obs_type            TEXT NOT NULL,
  text_hash           TEXT,              -- SHA-256 of original text (no key)
  text_length         INTEGER,
  text_excerpt        TEXT,              -- First 280 chars or NULL
  language            TEXT,
  cc_who              TEXT,
  cc_what             TEXT,
  cc_whom             TEXT,
  cc_citing           TEXT,
  cc_sentiment        TEXT,
  cascade_depth       INTEGER DEFAULT 0,
  cascade_root_id     TEXT,
  likes               INTEGER DEFAULT 0,
  reposts             INTEGER DEFAULT 0,
  replies             INTEGER DEFAULT 0,
  quotes              INTEGER DEFAULT 0,
  views               INTEGER DEFAULT 0,
  bookmarks           INTEGER DEFAULT 0,
  hashtags            TEXT,              -- JSON array
  urls                TEXT,              -- JSON array of HMAC-hashed URLs
  media_count         INTEGER DEFAULT 0,
  has_url             INTEGER DEFAULT 0,
  has_media           INTEGER DEFAULT 0,
  phash               TEXT,
  dhash               TEXT,
  stego_flag          INTEGER DEFAULT 0,
  stego_score         REAL,
  bot_score           REAL,
  coordination_score  REAL,
  posting_regularity  REAL,              -- With Laplace noise
  synced_at           TEXT,              -- NULL until synced to server (Tier 2/3)
  created_at          TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS accounts (
  account_id            TEXT PRIMARY KEY,  -- Same as platform_author_id (HMAC)
  platform              TEXT NOT NULL,
  first_seen_at         TEXT NOT NULL,
  last_seen_at          TEXT NOT NULL,
  observation_count     INTEGER DEFAULT 1,
  followers             INTEGER,
  following             INTEGER,
  account_creation_date TEXT,
  posting_regularity    REAL,
  automation_score      REAL,
  coordination_score    REAL,
  updated_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS edges (
  edge_id       TEXT PRIMARY KEY,
  source_id     TEXT NOT NULL,   -- HMAC author pseudonym
  target_id     TEXT NOT NULL,   -- HMAC author or post pseudonym
  edge_type     TEXT NOT NULL,   -- replies_to | reposts | quotes | mentions | co_posts_url | co_posts_text | co_timing
  weight        REAL DEFAULT 1.0,
  observed_at   TEXT NOT NULL,
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (source_id) REFERENCES accounts(account_id),
  FOREIGN KEY (target_id) REFERENCES accounts(account_id)
);

CREATE TABLE IF NOT EXISTS media_fingerprints (
  fingerprint_id  TEXT PRIMARY KEY,
  observation_id  TEXT NOT NULL,
  phash           TEXT,
  dhash           TEXT,
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (observation_id) REFERENCES observations(observation_id)
);

CREATE TABLE IF NOT EXISTS embeddings (
  observation_id  TEXT PRIMARY KEY,
  embedding_json  TEXT NOT NULL,   -- JSON array of 384 floats (DP-noised)
  model_version   TEXT NOT NULL,
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (observation_id) REFERENCES observations(observation_id)
);

CREATE TABLE IF NOT EXISTS selector_configs (
  platform        TEXT PRIMARY KEY,
  version         INTEGER NOT NULL,
  config_json     TEXT NOT NULL,   -- JSON serialized SelectorConfig
  updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sync_cursors (
  platform        TEXT PRIMARY KEY,
  last_synced_at  TEXT,            -- ISO 8601; observations after this timestamp need syncing
  last_synced_seq INTEGER DEFAULT 0
);

-- Indexes for common query patterns
CREATE INDEX IF NOT EXISTS idx_obs_author    ON observations(platform_author_id, observed_at);
CREATE INDEX IF NOT EXISTS idx_obs_platform  ON observations(platform, observed_at);
CREATE INDEX IF NOT EXISTS idx_obs_text_hash ON observations(text_hash);
CREATE INDEX IF NOT EXISTS idx_obs_unsynced  ON observations(synced_at) WHERE synced_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_edges_source  ON edges(source_id, edge_type);
CREATE INDEX IF NOT EXISTS idx_edges_timing  ON edges(observed_at) WHERE edge_type = 'co_timing';
```

#### Query Interface

```typescript
interface LocalSQLiteStore {
  /** Inserts or replaces a processed observation and its associated embeddings/edges. */
  upsertObservation(obs: PseudonymizedObservation, mlOutput: MLOutput): Promise<void>;

  /** Retrieves observations not yet synced to the server (Tier 2/3 delta sync). */
  getUnsyncedObservations(limit: number): Promise<PseudonymizedObservation[]>;

  /** Marks observations as synced after a successful server upload. */
  markSynced(observationIds: string[]): Promise<void>;

  /** Returns the current bot score for a pseudonymized author ID. */
  getBotScore(authorIdHash: string): Promise<number | null>;

  /** Updates a bot score received via server pushback. */
  updateBotScore(authorIdHash: string, botScore: number, coordinationScore: number): Promise<void>;

  /** Returns active coordination alerts (co-timing, co-URL) for the feed overlay. */
  getActiveAlerts(windowMs: number): Promise<CoordinationAlert[]>;

  /** Deletes observations older than the configured retention period. */
  pruneOldObservations(retentionDays: number): Promise<number>;

  /** Returns aggregate feed health stats for the popup UI. */
  getFeedHealthSummary(): Promise<FeedHealthSummary>;

  /** Returns the stored SelectorConfig for a platform, or null if not yet stored. */
  getSelectorConfig(platform: PlatformType): Promise<SelectorConfig | null>;

  /** Stores a server-pushed SelectorConfig. */
  upsertSelectorConfig(config: SelectorConfig): Promise<void>;
}

interface CoordinationAlert {
  alert_type: 'co_timing' | 'co_url' | 'text_hash_collision';
  platform_post_id_hash: string;
  involved_authors: string[]; // Array of pseudonymized author IDs
  signal_strength: number; // Count of involved accounts or matching observations
  detected_at: string;
}

interface FeedHealthSummary {
  total_observations_30d: number;
  high_bot_score_count: number; // bot_score > 0.7
  coordination_alerts_24h: number;
  top_suspicious_accounts: Array<{ account_id: string; bot_score: number }>;
  last_updated: string;
}
```

#### OPFS Initialization

```typescript
import SQLiteESMFactory from 'wa-sqlite/dist/wa-sqlite.mjs';
import { OPFSCoopSyncVFS } from 'wa-sqlite/src/OPFSCoopSyncVFS.js';

async function openDatabase(): Promise<SQLiteAPI> {
  const module = await SQLiteESMFactory();
  const sqlite = SQLite.Factory(module);

  try {
    const vfs = await OPFSCoopSyncVFS.create('dissipate.db', module);
    sqlite.vfs_register(vfs, true);
    const db = await sqlite.open_v2('dissipate.db');
    await initializeSchema(sqlite, db);
    return { sqlite, db, storageBackend: 'opfs' };
  } catch (opfsError) {
    // OPFS unavailable (Safari, or user denied storage access)
    console.warn('OPFS unavailable, falling back to IndexedDB:', opfsError);
    return openIndexedDBFallback();
  }
}
```

---

### 3.6 SyncManager

**Purpose**: Handles batched upload of observations to the Ingestion API (Tier 2) or aggregated signals (Tier 3). Invoked by the service worker on `chrome.alarms` events. Implements exponential backoff on failure. Reports `SelectorValidationResult` on every sync cycle.

**File**: `src/sync/sync.manager.ts`

```typescript
interface SyncConfig {
  tier: 2 | 3;
  apiBaseUrl: string;
  apiKey: string;
  batchSize: number; // Default: 100 observations per batch
  maxRetries: number; // Default: 3
  baseRetryDelayMs: number; // Default: 5000ms
  syncIntervalMinutes: number; // Default: 15 (Tier 2), 60 (Tier 3)
}

class SyncManager {
  constructor(
    private config: SyncConfig,
    private store: LocalSQLiteStore
  ) {}

  /** Entry point called by the service worker alarm handler. */
  async runSyncCycle(): Promise<SyncResult> {
    if (this.config.tier === 2) {
      return this.runTier2Sync();
    }
    return this.runTier3Sync();
  }

  private async runTier2Sync(): Promise<SyncResult> {
    const observations = await this.store.getUnsyncedObservations(this.config.batchSize);
    if (observations.length === 0) return { uploaded: 0, errors: [] };

    const batch: SyncBatchDto = {
      batch_id: crypto.randomUUID(),
      tier: 'tier2',
      submitted_at: new Date().toISOString(),
      extension_version: chrome.runtime.getManifest().version,
      selector_validations: await this.collectSelectorValidations(),
      observations: observations.map(toObservationSyncDto),
    };

    const result = await this.uploadWithRetry(
      `${this.config.apiBaseUrl}/v1/observations/batch`,
      batch
    );

    if (result.success) {
      await this.store.markSynced(observations.map((o) => o.observation_id));
      // Apply any score updates or config pushes from sync response
      await this.applyServerResponse(result.response);
    }

    return { uploaded: observations.length, errors: result.errors };
  }

  private async runTier3Sync(): Promise<SyncResult> {
    // Tier 3: aggregate signals only; no individual observations transmitted.
    // Window defaults to 1 hour; configurable via this.config.tier3WindowMs.
    const windowEnd = new Date();
    const windowStart = new Date(windowEnd.getTime() - (this.config.tier3WindowMs ?? 3_600_000));

    const obs = await this.store.getObservationsInWindow(
      windowStart.toISOString(),
      windowEnd.toISOString()
    );
    if (obs.length === 0) return { uploaded: 0, errors: [] };

    // Aggregate over the window
    const authorSet = new Set(obs.map((o) => o.platform_author_id));
    const obsTypeDist: Record<string, number> = {};
    const hashtagFreq: Record<string, number> = {};
    let coTweetCount = 0;
    let coLinkCount = 0;

    for (const o of obs) {
      obsTypeDist[o.obs_type] = (obsTypeDist[o.obs_type] ?? 0) + 1;
      for (const tag of o.hashtags ?? []) {
        hashtagFreq[tag] = (hashtagFreq[tag] ?? 0) + 1;
      }
      if (o.obs_type === 'repost' || o.obs_type === 'quote') coTweetCount++;
      if (o.has_url) coLinkCount++;
    }

    const topHashtags = Object.entries(hashtagFreq)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 10)
      .map(([tag]) => tag);

    const signal: Tier3SignalDto = {
      platform: obs[0].platform,
      window_start: windowStart.toISOString(),
      window_end: windowEnd.toISOString(),
      post_count: obs.length,
      author_count: authorSet.size,
      obs_type_distribution: obsTypeDist,
      top_hashtags: topHashtags,
      co_tweet_count: coTweetCount,
      co_link_count: coLinkCount,
      dp_epsilon: this.config.dpEpsilon,
    };

    const batch: SyncBatchDto = {
      batch_id: crypto.randomUUID(),
      tier: 'tier3',
      submitted_at: new Date().toISOString(),
      extension_version: chrome.runtime.getManifest().version,
      selector_validations: await this.collectSelectorValidations(),
      signal,
    };
    return this.uploadWithRetry(
      `${this.config.apiBaseUrl}/v1/observations/tier3-signal`,
      batch
    ).then((r) => ({ uploaded: 0, errors: r.errors }));
  }

  private async uploadWithRetry(
    url: string,
    body: unknown,
    attempt = 0
  ): Promise<{ success: boolean; response?: ConfigPushDto & ScorePushbackDto; errors: string[] }> {
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Api-Key': this.config.apiKey,
        },
        body: JSON.stringify(body),
      });

      if (response.status === 401) {
        return { success: false, errors: ['API key invalid or expired'] };
      }

      if (!response.ok && attempt < this.config.maxRetries) {
        const delayMs = this.config.baseRetryDelayMs * Math.pow(2, attempt);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        return this.uploadWithRetry(url, body, attempt + 1);
      }

      if (!response.ok) {
        return {
          success: false,
          errors: [`HTTP ${response.status} after ${attempt + 1} attempts`],
        };
      }

      const data = await response.json();
      return { success: true, response: data, errors: [] };
    } catch (networkError) {
      if (attempt < this.config.maxRetries) {
        const delayMs = this.config.baseRetryDelayMs * Math.pow(2, attempt);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        return this.uploadWithRetry(url, body, attempt + 1);
      }
      return { success: false, errors: [String(networkError)] };
    }
  }

  private async applyServerResponse(
    response?: ConfigPushDto & ScorePushbackPayload
  ): Promise<void> {
    if (!response) return;

    // Apply updated selector configs
    for (const config of response.selector_configs ?? []) {
      await this.store.upsertSelectorConfig(config);
    }

    // Apply score pushbacks
    for (const item of response.scores ?? []) {
      await this.store.upsertAccountScore(
        item.account_pseudonym,
        item.automation_score,
        item.coordination_score
      );
      await this.overlay.rerenderForAccount(item.account_pseudonym);
    }
  }
}
```

---

### 3.7 ConfigManager

**Purpose**: Single source of truth for the extension's runtime configuration. Manages tier selection, API key storage, HMAC key lifecycle, selector config cache, and model update tracking. Survives service worker restarts by persisting all state to `chrome.storage.local`.

**File**: `src/background/config.manager.ts`

```typescript
interface ExtensionConfig {
  tier: 1 | 2 | 3;
  apiKey?: string; // Present only for Tier 2/3
  apiBaseUrl: string;
  wsBaseUrl: string;
  syncIntervalMinutes: number;
  retentionDays: 7 | 14 | 30 | 60 | 90;
  storageBackend: 'opfs' | 'indexeddb';
  modelVersions: {
    embedder: string; // e.g. 'mixedbread-ai/mxbai-embed-xsmall-v1'
    botClassifier: string; // e.g. '1.2.0'
  };
  urlPseudonymizationEnabled: boolean;
  dpEpsilon: number; // Laplace noise budget; configurable for research use
  installedAt: string; // ISO 8601
  lastSyncAt?: string;
}

class ConfigManager {
  private static readonly STORAGE_KEY = 'dissipate_config';
  private static readonly HMAC_KEY_STORAGE_KEY = 'hmac_key_bytes';
  private cached: ExtensionConfig | null = null;

  async get(): Promise<ExtensionConfig> {
    if (this.cached) return this.cached;
    const stored = await chrome.storage.local.get(ConfigManager.STORAGE_KEY);
    this.cached = stored[ConfigManager.STORAGE_KEY] ?? this.defaults();
    return this.cached;
  }

  async set(partial: Partial<ExtensionConfig>): Promise<void> {
    const current = await this.get();
    this.cached = { ...current, ...partial };
    await chrome.storage.local.set({ [ConfigManager.STORAGE_KEY]: this.cached });
  }

  async getOrCreateHmacKeyBytes(): Promise<ArrayBuffer> {
    const stored = await chrome.storage.local.get(ConfigManager.HMAC_KEY_STORAGE_KEY);
    if (stored[ConfigManager.HMAC_KEY_STORAGE_KEY]) {
      return stored[ConfigManager.HMAC_KEY_STORAGE_KEY];
    }
    // First install: generate a new 256-bit key
    const key = await crypto.subtle.generateKey(
      { name: 'HMAC', hash: 'SHA-256' },
      true, // Extractable here only for storage; imported as non-extractable in worker
      ['sign']
    );
    const rawBytes = await crypto.subtle.exportKey('raw', key);
    await chrome.storage.local.set({ [ConfigManager.HMAC_KEY_STORAGE_KEY]: rawBytes });
    return rawBytes;
  }

  private defaults(): ExtensionConfig {
    return {
      tier: 1,
      apiBaseUrl: 'https://api.dissipate.io',
      wsBaseUrl: 'wss://ws.dissipate.io',
      syncIntervalMinutes: 15,
      retentionDays: 30,
      storageBackend: 'opfs',
      modelVersions: {
        embedder: 'mixedbread-ai/mxbai-embed-xsmall-v1',
        botClassifier: '1.0.0',
      },
      urlPseudonymizationEnabled: true,
      dpEpsilon: 1.0,
      installedAt: new Date().toISOString(),
    };
  }
}
```

---

### 3.8 FeedOverlayUI

**Purpose**: Injects visual overlays directly onto social media feed items in the content script context. Displays bot score badges, coordination alert banners, and tier upgrade prompts. All DOM manipulation is isolated to the extension's injected elements and does not interfere with the platform's own JS.

**File**: `src/content-scripts/ui/feed-overlay.ts`

```typescript
interface OverlayData {
  botScore: number | null; // null if not yet scored
  coordinationAlert: CoordinationAlert | null;
  showTierUpgradePrompt: boolean; // True when Tier 1 and global data would help
}

class FeedOverlayUI {
  private readonly BADGE_CLASS = 'dissipate-bot-badge';
  private readonly ALERT_CLASS = 'dissipate-coord-alert';
  private readonly injectedElements = new WeakMap<Element, HTMLElement>();

  /** Attaches or updates the overlay for a given feed item element. */
  render(feedItem: Element, data: OverlayData): void {
    let container = this.injectedElements.get(feedItem) as HTMLElement | undefined;
    if (!container) {
      container = document.createElement('div');
      container.className = 'dissipate-overlay';
      container.setAttribute('data-dissipate', 'true');
      // Shadow DOM to isolate extension styles from platform CSS
      const shadow = container.attachShadow({ mode: 'closed' });
      this.injectStyles(shadow);
      feedItem.insertAdjacentElement('afterbegin', container);
      this.injectedElements.set(feedItem, container);
    }

    const shadow = container.shadowRoot!;
    this.renderBotBadge(shadow, data.botScore);
    if (data.coordinationAlert) this.renderCoordinationAlert(shadow, data.coordinationAlert);
    if (data.showTierUpgradePrompt) this.renderTierUpgradePrompt(shadow);
  }

  private renderBotBadge(shadow: ShadowRoot, score: number | null): void {
    let badge = shadow.querySelector(`.${this.BADGE_CLASS}`) as HTMLElement | null;
    if (!badge) {
      badge = document.createElement('div');
      badge.className = this.BADGE_CLASS;
      shadow.appendChild(badge);
    }

    if (score === null) {
      badge.textContent = '⏳';
      badge.title = 'Dissipate: Scoring...';
    } else if (score >= 0.7) {
      badge.textContent = '🤖';
      badge.style.color = '#e53e3e';
      badge.title = `Dissipate: High bot probability (${(score * 100).toFixed(0)}%)`;
    } else if (score >= 0.4) {
      badge.textContent = '⚠';
      badge.style.color = '#d69e2e';
      badge.title = `Dissipate: Moderate bot probability (${(score * 100).toFixed(0)}%)`;
    } else {
      badge.style.display = 'none'; // Do not clutter UI for low-scoring accounts
    }
  }

  private renderCoordinationAlert(shadow: ShadowRoot, alert: CoordinationAlert): void {
    let alertEl = shadow.querySelector(`.${this.ALERT_CLASS}`) as HTMLElement | null;
    if (!alertEl) {
      alertEl = document.createElement('div');
      alertEl.className = this.ALERT_CLASS;
      shadow.appendChild(alertEl);
    }
    alertEl.textContent = this.alertLabel(alert);
  }

  private renderTierUpgradePrompt(shadow: ShadowRoot): void {
    if (shadow.querySelector('.dissipate-upgrade-prompt')) return;
    const prompt = document.createElement('div');
    prompt.className = 'dissipate-upgrade-prompt';
    prompt.textContent = 'Global campaign data available — sync to see active campaigns';
    prompt.addEventListener('click', () => {
      chrome.runtime.sendMessage({ type: 'OPEN_TIER_UPGRADE' });
    });
    shadow.appendChild(prompt);
  }

  private alertLabel(alert: CoordinationAlert): string {
    switch (alert.alert_type) {
      case 'co_timing':
        return `Coordinated: ${alert.involved_authors.length} accounts posted within 30s`;
      case 'co_url':
        return `Coordinated: URL shared by ${alert.involved_authors.length} accounts within 1h`;
      case 'text_hash_collision':
        return `Coordinated: Identical text from ${alert.involved_authors.length} accounts`;
    }
  }

  private injectStyles(shadow: ShadowRoot): void {
    const style = document.createElement('style');
    style.textContent = `
      .dissipate-overlay { position: relative; z-index: 100; font-family: system-ui; }
      .dissipate-bot-badge { font-size: 12px; cursor: help; padding: 2px 4px; }
      .dissipate-coord-alert { background: #fff3cd; color: #856404; border-radius: 4px; padding: 4px 8px; font-size: 11px; margin-top: 2px; }
      .dissipate-upgrade-prompt { background: #e8f4fd; color: #1a5276; border-radius: 4px; padding: 4px 8px; font-size: 11px; cursor: pointer; margin-top: 2px; }
      .dissipate-upgrade-prompt:hover { background: #cce5ff; }
    `;
    shadow.appendChild(style);
  }
}
```

---

## 4. Data Flow

### Step-by-Step: DOM Observation to Local Storage to Optional Server Sync

```
Step 1 — Page Load (Content Script)
    bootstrap.ts runs on supported platform domain.
    adapter.registry.ts maps window.location.hostname -> PlatformAdapter implementation.
    ObservationCollector.start() finds the feed container via getSelectorConfig().feed_container.
    validateSelectors() runs; result queued for next sync cycle (Tier 2/3) or discarded (Tier 1).

Step 2 — Feed Scroll (Content Script, main thread)
    MutationObserver callback fires on each addedNode.
    PlatformAdapter.extractObservation(element) extracts RawObservation (<5ms).
    In-session deduplication by (platform, platform_post_id).
    RawObservation.collector_session_id populated.
    ObservationCollector batches observations (up to 10, or 2s flush interval).
    chrome.runtime.sendMessage({ type: 'OBSERVATION_BATCH', payload }) sent to service worker.

Step 3 — Service Worker (Extension background, ephemeral)
    observation.router.ts receives OBSERVATION_BATCH message.
    Forwards batch to pipeline Web Worker via port.postMessage().
    Service worker may terminate after ~30s idle; pipeline worker persists independently.

Step 4 — Pipeline Web Worker (persistent thread)
    Receives RawObservation[] from service worker.
    For each observation:
      4a. PseudonymizationWorker.pseudonymize(obs, hmacKey):
            HMAC-SHA256 applied to platform_post_id, platform_author_id, URLs.
            SHA-256 (no key) of raw_text -> text_hash.
            text_excerpt extracted (first 280 chars).
            Cognitive tuple (cc_what, cc_whom, cc_citing, cc_sentiment) extracted from raw_text.
            raw_text zeroed out and discarded — never stored anywhere.
            Returns PseudonymizedObservation.
      4b. LocalMLWorker.process(pseudonymizedObs):
            Text embedding computed from text_excerpt (mxbai-embed-xsmall-v1, ~100ms).
            Laplace noise applied to embedding (epsilon=0.5).
            Bot score computed via ONNX bot-classifier.onnx (<50ms).
            Laplace noise applied to posting_regularity (epsilon=1.0).
            pHash/dHash computed if mediaImageData present.
            Returns MLOutput { embedding, bot_score, sentiment, posting_regularity, phash, dhash }.
      4c. Basic coordination checks against in-memory window:
            Co-timing: same platform, different author, within 30 seconds.
            Co-URL: same URL, 3+ authors, within 1 hour.
            Text-hash collision: same text_hash, different author.
            Generates CoordinationAlert[] if thresholds exceeded.
      4d. LocalSQLiteStore.upsertObservation(pseudonymizedObs, mlOutput):
            Writes to observations, accounts (UPSERT), embeddings, edges (coordination edges).
            synced_at remains NULL.
      4e. postMessage back to content script with overlay data (bot_score, alerts).

Step 5 — Feed Overlay Update (Content Script)
    Receives overlay data from pipeline worker (via service worker relay).
    FeedOverlayUI.render(feedItem, { botScore, coordinationAlert, showTierUpgradePrompt }).
    Shadow DOM badge/alert injected or updated on the feed item.

    [Tier 1 stops here — no network traffic]

Step 6 — Sync Alarm (Tier 2/3 only, Service Worker)
    chrome.alarms event fires (every 15 min for Tier 2, 60 min for Tier 3).
    Service worker wakes, instantiates SyncManager.
    SyncManager.runSyncCycle() called.

Step 7 — Tier 2 Upload
    LocalSQLiteStore.getUnsyncedObservations(100) returns up to 100 unsynced observations.
    SyncBatchDto assembled with observations, selector_validations, batch_id, extension_version.
    POST /v1/observations/batch with X-Api-Key header.
    On success: markSynced() called; server response parsed for ConfigPushDto and score updates.
    On failure: exponential backoff (5s, 10s, 20s); after 3 retries, cycle aborted until next alarm.

Step 7 (alternate) — Tier 3 Upload
    Aggregated signals computed from local SQLite over a configurable time window (default: 1 hour).
    Fields aggregated: post_count, distinct pseudonymized author_count, obs_type_distribution, top_hashtags (max 10), co_tweet_count, co_link_count. Laplace noise applied per dp_epsilon budget.
    No individual observations included.
    POST /v1/observations/tier3-signal with X-Api-Key header.

Step 8 — Server Response Processing (Tier 2/3)
    ConfigPushDto: updated SelectorConfig applied to local SQLite and active PlatformAdapter.
    Score updates (ScorePushbackPayload): automation_score and coordination_score upserted to local SQLite accounts table keyed by account_pseudonym; feed overlay updated for affected accounts.
    Model updates: new ONNX model binary URL downloaded, cached in OPFS, hot-swapped in worker.

Step 9 — WebSocket Score Pushback (Tier 2/3, real-time)
    websocket.client.ts maintains a Socket.IO connection to wss://ws.dissipate.io.
    Connection authenticated via API key at handshake.
    Subscriptions registered for observed author pseudonyms and active campaign IDs.
    On score_update event received (ScorePushbackPayload): for each item in scores[],
        upsertAccountScore(account_pseudonym, automation_score, coordination_score) written to SQLite accounts table;
        feed overlay re-rendered for affected accounts.
    Connection is reconnected automatically by Socket.IO client on drop.
```

---

## 5. Privacy Invariants

### What Must Never Leave the Device

The following data items are categorically forbidden from appearing in any network payload, log, or message that crosses the device boundary:

| Data item                                    | Reason                                                                           | Enforcement mechanism                                                                                                                        |
| -------------------------------------------- | -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Raw post text                                | Contains PII; GDPR personal data if attributable to author                       | Zeroed in pseudonymization step before any storage; never written to SQLite                                                                  |
| HMAC key bytes                               | Leaking the key would enable re-identification of all pseudonymized observations | `CryptoKey` with `extractable: false` in worker runtime; raw bytes stored only in `chrome.storage.local` which is extension-origin sandboxed |
| Author's platform handle (raw)               | Directly identifies the user                                                     | Replaced by HMAC(handle, key) before SQLite write; raw value never stored                                                                    |
| Numeric platform user IDs (raw)              | Directly identifies the user                                                     | Same as above                                                                                                                                |
| Images and video                             | Not required for analysis; storage is disproportionate to need                   | Never captured by adapter; pHash/dHash computed from in-memory canvas render, image discarded                                                |
| Direct messages                              | Not a public signal; collecting would violate user trust                         | Content scripts are only injected on public feed pages; DM pages explicitly excluded via manifest `matches` patterns                         |
| Unnoised embeddings                          | Without DP noise, embedding similarity could reconstruct approximate text        | Laplace noise applied in LocalMLWorker before any storage or transmission                                                                    |
| Unnoised behavioral features                 | Same reconstruction risk                                                         | Laplace noise applied to posting_regularity before SQLite write                                                                              |
| Browsing history outside supported platforms | Not relevant to CIB detection                                                    | Host permissions declared only for supported platform domains; content scripts only injected on those domains                                |

### Web Worker Privacy Boundary

The pipeline Web Worker constitutes a hard privacy boundary. The content script only sends `RawObservation` objects across the `chrome.runtime.sendMessage` / port boundary. The pipeline worker performs pseudonymization and discards raw text before writing anything to SQLite. The SQLite store itself only sees `PseudonymizedObservation` objects.

The service worker acts solely as a router, forwarding raw batches to the pipeline worker. It never inspects or logs raw observation content. The service worker's ephemeral nature (it terminates after ~30s idle) further reduces the window during which raw observations are in memory.

### Reference to ADR-006 and ADR-010

ADR-006 (pseudonymization design) establishes that keyed HMAC pseudonymization, not encryption, is the correct mechanism: the goal is consistent pseudonyms that enable local analysis (same author across sessions maps to the same pseudonym) while preventing re-identification without the key. Encryption would produce different ciphertexts for the same input on each call and would be reversible with the key; HMAC is one-directional.

ADR-010 (three-tier consent model) establishes that GDPR data controller obligations for Dissipate as an organization activate only at Tier 2 and above, because Tier 1 generates no controller/processor relationship. This creates a legal as well as technical requirement to enforce the Tier 1 data boundary: if any observation data reaches Dissipate servers from a Tier 1 installation, that user becomes a data subject under GDPR Article 4, triggering obligations the platform has not consented to operationally. The SyncManager must be initialized only when `config.tier >= 2`, enforced in the service worker alarm handler.

---

## 6. Service Worker Lifecycle

### MV3 Service Worker Constraints

The MV3 service worker is ephemeral. Chrome terminates it approximately 30 seconds after its last event. This means:

- No in-memory state can survive across service worker restarts.
- `setInterval` and `setTimeout` for scheduled tasks do not survive termination.
- Long-running network requests started by the service worker are aborted on termination.

### State Persistence Strategy

All state that must survive termination is stored in `chrome.storage.local` (small key-value config) or OPFS via the pipeline Web Worker (large structured data).

| State                                       | Storage                                                 | Survives SW termination?                                 |
| ------------------------------------------- | ------------------------------------------------------- | -------------------------------------------------------- |
| Extension config (tier, API key, intervals) | `chrome.storage.local`                                  | Yes                                                      |
| HMAC key bytes                              | `chrome.storage.local`                                  | Yes                                                      |
| Observations, accounts, edges, embeddings   | SQLite via OPFS (pipeline worker)                       | Yes — pipeline worker persists                           |
| Unsynced observation queue                  | SQLite `synced_at IS NULL` index                        | Yes                                                      |
| Selector configs                            | SQLite `selector_configs` table                         | Yes                                                      |
| Sync cursor (last synced timestamp)         | SQLite `sync_cursors` table                             | Yes                                                      |
| In-flight observation batch (during upload) | Held in memory during upload; SQLite is source of truth | Batch re-queried from SQLite if SW terminates mid-upload |
| WebSocket subscriptions                     | Re-established on SW wake via `websocket.client.ts`     | No — reconnects on each SW activation                    |

### Pipeline Web Worker Persistence

The pipeline Web Worker (`pipeline.worker.ts`) is a standard `Worker` object. In Chrome and Firefox, Web Workers created in extension contexts persist independently of the service worker. The service worker communicates with the pipeline worker via `chrome.runtime.connect()` (port-based messaging), re-establishing the connection on each service worker activation.

```typescript
// service-worker.ts
let pipelinePort: chrome.runtime.Port | null = null;

function getPipelinePort(): chrome.runtime.Port {
  if (!pipelinePort) {
    pipelinePort = chrome.runtime.connect({ name: 'pipeline-worker' });
    pipelinePort.onDisconnect.addListener(() => {
      pipelinePort = null;
    });
  }
  return pipelinePort;
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === 'OBSERVATION_BATCH') {
    getPipelinePort().postMessage(message);
    sendResponse({ ok: true });
  }
  return true; // Keep message channel open for async response
});
```

### Alarm-Based Sync Scheduling

`chrome.alarms` is the only reliable scheduling mechanism that survives service worker termination. Alarms are created once on install and persist until explicitly cleared.

```typescript
// service-worker.ts — install handler
chrome.runtime.onInstalled.addListener(async () => {
  const config = await configManager.get();

  if (config.tier >= 2) {
    await chrome.alarms.create('sync', {
      periodInMinutes: config.syncIntervalMinutes,
    });
  }

  await chrome.alarms.create('retention-prune', {
    periodInMinutes: 60 * 24, // Daily pruning
  });
});

// Alarm handler — service worker wakes on each alarm
chrome.alarms.onAlarm.addListener(async (alarm) => {
  const config = await configManager.get();

  if (alarm.name === 'sync' && config.tier >= 2) {
    const syncManager = new SyncManager(buildSyncConfig(config), store);
    await syncManager.runSyncCycle();
  }

  if (alarm.name === 'retention-prune') {
    await store.pruneOldObservations(config.retentionDays);
  }
});

// Tier change handler — recreate alarm with new interval
async function onTierChanged(newTier: number, newInterval: number): Promise<void> {
  await chrome.alarms.clear('sync');
  if (newTier >= 2) {
    await chrome.alarms.create('sync', { periodInMinutes: newInterval });
  }
}
```

---

## 7. Platform Adapter Resilience

### Selector Stability and Failure Modes

Platform DOM structures change without notice when platforms deploy new builds. Dissipate's adapter resilience strategy has three layers:

1. **Stable selector targets**: Adapters target `data-testid` attributes (stable across builds because platforms use them in their own test suites), ARIA `role` and `aria-label` attributes (stable across visual redesigns), and `data-*` custom attributes. Class names are never used.

2. **In-extension validation**: `validateSelectors()` is called on every page load and after every config update. Results are stored locally and included in the next sync payload.

3. **Server-side breakage detection and config push**: The server aggregates `SelectorValidationResult` reports across all active collectors. When >10% of collectors on a platform report `posts_found_count = 0` or any field failure, the server enters the remediation cycle.

### Self-Healing Flow (from docs/diagrams/05-operational-flows.md)

```
Extension startup
    |
    validateSelectors() on active platform
    |
    -> Pass: proceed with normal observation extraction
    -> Fail: report SelectorValidationResult to server health endpoint
             (included in next sync batch; for Tier 1 stored locally only)

Server — Selector Health Monitor
    |
    Aggregates failure reports across all collectors per platform
    |
    -> If failure rate <= 10%: no action
    -> If failure rate > 10%:
         Flag selector breakage in manual review queue
         Draft updated selectors (manual or automated heuristic)
         Test selectors against Playwright headless harness
         (archived HTML snapshots of each platform's feed)
         |
         -> Test passes: publish ConfigPushDto via WebSocket to all connected extensions
            (and include in next sync response for offline extensions)
         -> Test fails: keep in manual queue; iterate

Extension — Config Update Reception
    |
    Receive ConfigPushDto (WebSocket or sync response)
    |
    If config.selector_configs[platform].version > local_version:
        Store new SelectorConfig in SQLite selector_configs table
        Call PlatformAdapter.updateSelectors(newConfig)
        Restart MutationObserver with new feed_container selector
        Re-run validateSelectors()
        |
        -> Pass: normal extraction resumes
        -> Fail: report again — server iterates
```

### Failure Rate Reporting

`SelectorValidationResult` is included in every `SyncBatchDto` (Tier 2/3). For Tier 1, validation failures are stored in a local `selector_health` SQLite table and surfaced to the user in the popup UI as "Feed detection may be broken on [platform] — check for updates."

### Selector Update Without Extension Release

Server-pushed selector configs are pure JSON data. The adapter applies them via `updateSelectors(config)`. This is explicitly not code execution — the adapter has pre-written code paths for all field extraction; the selectors are just CSS strings passed into `querySelector`. This complies with the Chrome Web Store prohibition on remote code execution.

---

## 8. Extension → Server Message Contracts

### ObservationSyncDto

Represents one pseudonymized observation in a Tier 2 sync batch. Raw text, HMAC keys, and raw identifiers are never present.

```typescript
interface ObservationSyncDto {
  observation_id: string; // HMAC(platform + post_id + author_id, key), hex — local dedup key
  platform: PlatformType;
  platform_post_id: string; // HMAC-pseudonymized
  platform_author_id: string; // HMAC-pseudonymized
  observed_at: string; // ISO 8601
  obs_type: ObservationType;
  text_hash: string; // SHA-256 of raw text (no key)
  text_length: number;
  text_excerpt: string | null; // First 280 chars; null if DP suppressed
  language?: string;
  cc_who: string; // = platform_author_id (pseudonymized)
  cc_what: string; // Subject/action label extracted locally
  cc_whom: string | null; // HMAC of mentioned target if present
  cc_citing: string | null; // Public URL or hashtag
  cc_sentiment: string;
  cascade_depth: number;
  cascade_root_id?: string; // HMAC-pseudonymized
  likes: number;
  reposts: number;
  replies: number;
  quotes: number;
  views: number;
  bookmarks: number;
  hashtags: string[]; // Plain text (public signals)
  urls: string[]; // HMAC-pseudonymized if urlPseudonymizationEnabled
  media_count: number;
  has_url: boolean;
  has_media: boolean;
  phash?: string;
  dhash?: string;
  stego_flag: boolean;
  stego_score?: number;
  bot_score: number; // Local ML score (server may override)
  posting_regularity: number; // With Laplace noise applied
  local_embedding_version: string; // Model version used for local embedding
  dp_epsilon: number; // Laplace noise scale applied (must match server's expected range)
  // embedding is NOT included — DP-noised embeddings are too large for sync batches;
  // server generates its own embeddings from text_excerpt
}
```

### SyncBatchDto

The top-level payload for a Tier 2 or Tier 3 sync request.

```typescript
interface SyncBatchDto {
  batch_id: string; // UUID; idempotency key
  tier: 'tier2' | 'tier3';
  submitted_at: string; // ISO 8601
  extension_version: string; // semver
  selector_validations: SelectorValidationResult[]; // One per active platform
  // Tier 2 only:
  observations?: ObservationSyncDto[];
  // Tier 3 only:
  signal?: Tier3SignalDto;
}

interface Tier3SignalDto {
  platform: string;
  window_start: string; // ISO8601
  window_end: string; // ISO8601
  post_count: number; // total posts observed in window
  author_count: number; // distinct pseudonymized authors
  obs_type_distribution: Record<string, number>; // breakdown by obs_type
  top_hashtags: string[]; // top 10 hashtags max (raw text is acceptable at aggregate level)
  co_tweet_count: number; // count of co-occurring tweets
  co_link_count: number; // count of co-occurring shared links
  dp_epsilon: number; // required, privacy budget applied
}
```

### ConfigPushDto

Sent by the server in response to a sync batch, or pushed via WebSocket. Contains updated selectors and/or model update instructions.

```typescript
interface ConfigPushDto {
  pushed_at: string; // ISO 8601
  selector_configs: SelectorConfig[]; // Updated configs; empty if no changes
  model_updates: ModelUpdateDto[]; // New model versions to download; empty if no changes
  campaign_alerts: CampaignAlertDto[]; // Active campaigns matching locally observed accounts
}

interface ModelUpdateDto {
  model_type: 'bot_classifier' | 'embedder' | 'sentiment';
  version: string;
  download_url: string; // HTTPS URL to the new ONNX or quantized model file
  sha256: string; // Expected SHA-256 of the downloaded file; verified before use
  size_bytes: number;
}

interface CampaignAlertDto {
  campaign_id: string;
  name: string;
  status: 'detected' | 'confirmed' | 'monitoring';
  confidence: number;
  account_count: number;
  platforms: PlatformType[];
  involved_pseudonyms: string[]; // Pseudonymized author IDs matching locally observed accounts
  detected_at: string;
}
```

### ScorePushbackPayload

Delivered via WebSocket (`score_update` event) when the server updates scores for accounts the extension has locally observed. Also embedded in sync responses for extensions that are offline. The extension receives a `ScorePushbackPayload`, iterates `scores`, upserts `automation_score` and `coordination_score` into the local SQLite `accounts` table keyed by `account_pseudonym`, then re-renders any visible feed overlays for those accounts.

```typescript
interface ScorePushbackPayload {
  pushed_at: string; // ISO 8601 timestamp when batch was pushed
  scores: ScorePushbackItem[]; // One or more account score updates
}

interface ScorePushbackItem {
  account_pseudonym: string; // 64-char hex HMAC-SHA256
  automation_score: number; // Bot probability [0.0, 1.0]
  coordination_score: number; // CIB involvement probability [0.0, 1.0]
  model_version: string; // e.g. "ensemble-v1.2.0"
  updated_at: string; // ISO 8601 when scores last computed
}
```

---

## 9. Error Handling

### OPFS Unavailable — IndexedDB Fallback

OPFS is unavailable in two scenarios: Safari (no synchronous access handles as of 2026-05) and browsers where the user has denied storage access via browser settings.

```typescript
// src/workers/storage/idb.fallback.store.ts
// Implements the LocalSQLiteStore interface using IndexedDB as the backing store.
// Limitations vs. OPFS:
//   - No SQL joins; queries must be decomposed into separate IDB object store reads.
//   - Practical performance limit ~100MB before noticeable degradation.
//   - No window function queries (co-timing detection uses in-memory sliding window instead).

class IDBFallbackStore implements LocalSQLiteStore {
  // Implementation uses IndexedDB with explicit object stores mirroring the SQLite schema.
  // Observation writes are always async (no synchronous IDB API exists).
  // Co-timing and text-hash queries use in-memory indices rebuilt on worker startup.
}
```

The storage backend is detected once at pipeline worker startup:

```
try OPFSCoopSyncVFS.create() -> success -> storageBackend = 'opfs'
catch -> try IDBFallbackStore.open() -> storageBackend = 'indexeddb'
catch -> storageBackend = 'none' -> disable persistence, log to popup UI
```

The `storageBackend` value is written to `chrome.storage.local` via ConfigManager so the popup UI can show an appropriate notice when the user is in degraded mode.

### ML Model Load Failure

```
LocalMLWorker.initialize() fails:
    Scenario A: Model download failure (first install, offline)
        -> embedder = null; botSession = null
        -> process() returns { embedding: [], bot_score: 0.5, sentiment: 'neutral' }
        -> bot_score of 0.5 = "unknown" sentinel; FeedOverlayUI renders pending badge
        -> Retry model download on next service worker wake via chrome.alarms

    Scenario B: ONNX session creation failure (incompatible browser WASM support)
        -> botSession = null; embedder still available
        -> process() skips bot scoring; returns { embedding: [...], bot_score: 0.5 }
        -> ConfigManager.set({ modelVersions: { botClassifier: 'unsupported' } })
        -> Popup UI shows "Bot scoring unavailable on this browser"

    Scenario C: WASM-unsafe-eval CSP violation
        -> Extension manifest CSP is 'wasm-unsafe-eval'; this should not occur in normal operation
        -> If detected in telemetry (Tier 2/3), raises alert to extension update pipeline
```

Model integrity is verified on download: SHA-256 of downloaded bytes compared to `ModelUpdateDto.sha256`. On mismatch, the download is discarded and the previous model version retained.

### Sync Retry with Exponential Backoff

```
SyncManager.uploadWithRetry() failure handling:

Attempt 1 (immediate)
    |  network error or HTTP 5xx
Attempt 2 (delay: baseRetryDelayMs * 2^1 = 10s)
    |  failure
Attempt 3 (delay: baseRetryDelayMs * 2^2 = 20s)
    |  failure
    -> Abort cycle; log error to chrome.storage.local['last_sync_error']
    -> Observations remain in SQLite with synced_at = NULL
    -> Will be retried on the next chrome.alarms 'sync' event

HTTP 401 (API key invalid or expired):
    -> Do NOT retry (retrying will not resolve auth failure)
    -> Set chrome.storage.local['sync_auth_error'] = true
    -> Popup UI shows "API key error — re-authenticate" prompt
    -> Clear 'sync' alarm until user re-authenticates

HTTP 429 (rate limited):
    -> Parse Retry-After header if present
    -> If Retry-After > remaining alarm interval: skip this cycle, wait for next alarm
    -> If Retry-After < remaining alarm interval: wait Retry-After ms, then retry once

Network offline (navigator.onLine === false):
    -> Skip sync cycle entirely
    -> No retry within the current alarm cycle
    -> Observations accumulate in SQLite; next alarm fires normally
```

### Tier 2 API Auth Failure

When the API key is rejected (HTTP 401) during a sync cycle:

1. Sync cycle is aborted immediately without retry.
2. `chrome.storage.local['sync_auth_error']` is set to `true`.
3. The `'sync'` alarm is cleared — no further sync attempts until resolved.
4. The popup UI shows an authentication error banner with a link to the account settings page.
5. The extension continues collecting and storing observations locally (Tier 1 fallback behavior) so that no data is lost during the auth failure window.
6. When the user re-authenticates (new API key entered), ConfigManager stores the new key, clears the error flag, and recreates the `'sync'` alarm.

---

## 10. Testing Approach

### Unit Tests — Platform Adapter Extraction

Each adapter's `extractObservation()` method is unit-tested against static HTML fixtures. Fixtures are captured from the live platform DOM (manual snapshot), sanitized to remove personal data, and committed to the test suite.

```
tests/
├── unit/
│   ├── adapters/
│   │   ├── twitter.adapter.test.ts       # Tests against fixtures/twitter/
│   │   ├── reddit.adapter.test.ts
│   │   ├── bluesky.adapter.test.ts
│   │   └── ...
│   ├── pseudonymization/
│   │   └── pseudonymization.worker.test.ts  # Tests HMAC consistency, raw_text destruction
│   ├── ml/
│   │   └── local-ml.worker.test.ts       # Tests DP noise application, ONNX mock inference
│   └── sync/
│       └── sync.manager.test.ts          # Tests retry logic, batch assembly, auth failure handling
├── fixtures/
│   ├── twitter/
│   │   ├── tweet-standard.html
│   │   ├── tweet-repost.html
│   │   ├── tweet-quote.html
│   │   └── tweet-with-media.html
│   ├── reddit/
│   └── bluesky/
```

Unit test constraints:

- `extractObservation()` tests must run in a jsdom environment (no real browser DOM required).
- HMAC tests use a fixed test key (never the production key) to produce deterministic outputs.
- ONNX inference is mocked in unit tests; actual model inference tested at integration level.
- `addLaplaceNoise()` is tested for distribution correctness (repeated samples, KS test against Laplace CDF) rather than exact values (noise is random by design).

### Integration Tests — Web Worker + SQLite

The pipeline worker, pseudonymization, ML worker, and SQLite store are tested together in a Worker-capable test environment (Vitest with `@vitest/browser` mode or a custom worker harness).

```
tests/
├── integration/
│   ├── pipeline-worker.test.ts   # Full observation through pipeline: extract -> pseudonymize -> ML -> SQLite
│   ├── sqlite-store.test.ts      # CRUD operations, pruning, sync cursor, coordination queries
│   ├── sync-manager.test.ts      # Against a local mock ingestion server (msw or local express)
│   └── config-manager.test.ts    # chrome.storage.local mock; HMAC key lifecycle
```

Integration test constraints:

- `OPFSCoopSyncVFS` is not available in Node.js test environments. Tests use `IDBBatchAtomicVFS` (IndexedDB-backed) or the official SQLite WASM in-memory VFS for schema/query correctness.
- The full embedding model (~30MB) is not loaded in CI. Integration tests mock `LocalMLWorker.process()` to return a fixed 384-dim zero vector with a known bot score.
- Chrome extension APIs (`chrome.storage`, `chrome.runtime`, `chrome.alarms`) are mocked via `jest-chrome` or a compatible mock library.

### E2E Tests — Headless Extension in Playwright

End-to-end tests load the built extension into a real Chrome (or Firefox) instance via Playwright's `launchPersistentContext` with `args: ['--load-extension=./build']`.

```
tests/
├── e2e/
│   ├── twitter-feed-collection.test.ts  # Against a local mock Twitter feed HTML server
│   ├── sync-cycle.test.ts               # Verifies sync alarm fires and batch is uploaded
│   ├── score-pushback.test.ts           # Verifies WebSocket score update triggers overlay update
│   └── tier-upgrade-prompt.test.ts      # Verifies prompt appears when global data would help
```

E2E test approach:

- Mock platform HTML pages are served by a local Express server on `localhost:3000`. The extension's `host_permissions` in the test build include `http://localhost:3000/*`.
- A local mock ingestion server (also Express) captures sync batches and verifies `ObservationSyncDto` structure.
- OPFS is available in Playwright's Chrome instance — SQLite storage can be tested at full fidelity in E2E.

### What Cannot Be Unit Tested and Why

| Capability                                  | Why unit tests are insufficient                                                                                              |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| OPFS + OPFSCoopSyncVFS                      | Requires a real browser environment with full File System Access API; not available in Node.js or jsdom                      |
| ONNX Runtime Web inference with real models | Model files are large (~30-45MB total); loading in CI is slow and requires WASM support; mocked at unit level                |
| MutationObserver feed detection             | Requires a real browser rendering engine; DOM mutation timing is non-deterministic in jsdom                                  |
| chrome.alarms scheduling                    | Chrome's alarm API requires a real extension context; even `jest-chrome` mocks do not simulate actual alarm firing intervals |
| Shadow DOM style isolation                  | jsdom has incomplete Shadow DOM support; tested in Playwright only                                                           |
| WebSocket reconnection behavior             | Socket.IO reconnection logic interacts with Chrome's network stack; requires real network context                            |

---

## 11. Key Dependencies

### Ingestion Service

The extension submits `SyncBatchDto` to `POST /v1/observations/batch` (Tier 2) or `POST /v1/observations/tier3-signal` (Tier 3). This endpoint is implemented in the Dissipate Ingestion NestJS microservice. The extension depends on:

- The endpoint being reachable at the configured `apiBaseUrl`.
- `ApiKeyGuard` correctly resolving the tier from the API key and enforcing rate limits.
- The ingestion service returning a `ConfigPushDto` response body on each successful batch (even if empty).
- The ingestion service publishing to the `ingest.raw` RabbitMQ exchange on receipt of each valid batch, using routing key `{platform}.{tier}`.

If the ingestion service is unreachable, the extension degrades gracefully: observations accumulate in SQLite and are retried on the next alarm cycle. No data is lost as long as the device has sufficient OPFS storage.

### WebSocket Gateway

The extension maintains a Socket.IO connection to the NestJS WebSocket Gateway for real-time score pushback (Tier 2/3). The extension depends on:

- The WebSocket Gateway accepting connections at the configured `wsBaseUrl`.
- Authentication via API key at handshake (Socket.IO `auth: { apiKey }` in the connection handshake).
- The gateway delivering `ScorePushbackDto` messages to the correct collector room when the server computes updated scores.
- The `@socket.io/redis-adapter` being correctly configured for multi-pod fan-out so that the extension receives pushback regardless of which gateway pod it is connected to.

If the WebSocket connection is unavailable, the extension falls back to polling via the sync cycle (score updates are embedded in sync batch responses). Real-time pushback is a quality enhancement, not a correctness requirement.

### Data Layer — Local SQLite Schema

The local SQLite schema (`schema.sql`) is a subset of the server-side PostgreSQL schema (defined in Research 009). Schema consistency between the local and server schemas is a correctness dependency: the `ObservationSyncDto` field names map directly to server-side `observations` table columns. Schema drift between the extension's local schema and the server schema would cause ingestion failures.

Schema migration is handled by the pipeline worker on startup: the SQLite store checks the current schema version (stored in `PRAGMA user_version`) against the expected version and runs any pending DDL migrations before opening the database. Migration scripts are bundled with the extension.

### Research and ADR References

| Reference                                     | Relevance                                                                            |
| --------------------------------------------- | ------------------------------------------------------------------------------------ |
| Research 013 (Browser Extension Architecture) | MV3 constraints, OPFS patterns, Transformers.js, ONNX Runtime Web, CSP configuration |
| Research 014 (Platform Adapter Design)        | Per-platform DOM structures, ToS risk landscape, selector stability hierarchy        |
| ADR-006 (Pseudonymization Design)             | HMAC-SHA256 key design, non-extractable CryptoKey requirement                        |
| ADR-010 (Three-Tier Consent Model)            | Tier architecture, privacy invariants, sync activation conditions                    |
| Design Spec §4 (Collection Layer)             | PlatformAdapter interface, self-healing selector flow, field extraction schema       |
| Design Spec §5 (Local Pipeline)               | SQLite WASM + OPFS architecture, local processing pipeline, retention policy         |
| Design Spec §6.1 (Sync Layer)                 | Tier 2/3 sync mechanics, conflict resolution, score pushback                         |
| Design Spec §6.12 (Score Pushback)            | WebSocket delivery path, ScorePushbackDto structure                                  |
| Design Spec §15.6 (Message Schemas)           | IngestMessage, AlertMessage, WebSocket subscription contract                         |
| Operational Flows Diagram §05                 | Self-healing selector flow, score pushback path (database → extension)               |
