# Data Collector Service Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a Playwright-based headless browser service that collects real X/Twitter data by intercepting GraphQL API responses, pseudonymizes identifiers identically to the browser extension, and submits observation batches through the existing ingestion pipeline.

**Architecture:** Playwright drives authenticated browser sessions using injected cookies. A response interceptor captures X's internal GraphQL responses, a parser extracts tweet objects, a pseudonymizer applies HMAC-SHA256/SHA-256 hashing (same scheme as the extension), and an uploader POSTs batches to `/v1/observations/batch`. Four collection strategies (search, user timeline, home feed, thread expansion) rotate via a task queue.

**Tech Stack:** TypeScript, Playwright (Chromium), Node.js `crypto`, `yaml` for config, `commander` for CLI, Vitest for tests.

**Spec:** `docs/superpowers/specs/2026-05-20-data-collector-design.md`

---

## File Structure

```
services/data-collector/
├── src/
│   ├── main.ts                    # CLI entry point (collect | daemon)
│   ├── collector.ts               # Orchestrator — manages profiles, strategies, task queue
│   ├── browser/
│   │   ├── session.ts             # Playwright browser context + cookie injection
│   │   └── interceptor.ts         # Response interception + GraphQL pattern matching
│   ├── strategies/
│   │   ├── strategy.ts            # Base strategy interface
│   │   ├── search.strategy.ts     # Search page navigation + scrolling
│   │   ├── timeline.strategy.ts   # User timeline navigation
│   │   ├── feed.strategy.ts       # Home feed navigation
│   │   └── thread.strategy.ts     # Thread expansion navigation
│   ├── parser/
│   │   └── tweet.parser.ts        # GraphQL response → RawTweet extraction
│   ├── pipeline/
│   │   ├── pseudonymizer.ts       # HMAC-SHA256 / SHA-256 hashing (mirrors extension)
│   │   ├── mapper.ts              # RawTweet → ObservationItemDto
│   │   └── uploader.ts            # Batch POST to /v1/observations/batch
│   └── config/
│       └── config.ts              # YAML config loader + validation
├── tests/
│   ├── pseudonymizer.test.ts
│   ├── tweet-parser.test.ts
│   ├── mapper.test.ts
│   ├── interceptor.test.ts
│   ├── uploader.test.ts
│   ├── config.test.ts
│   ├── session.test.ts
│   ├── search.strategy.test.ts
│   ├── collector.test.ts
│   └── fixtures/
│       ├── search-timeline.json   # Real GraphQL response sample
│       ├── user-tweets.json       # Real GraphQL response sample
│       ├── home-timeline.json     # Real GraphQL response sample
│       ├── tweet-detail.json      # Real GraphQL response sample
│       └── cookies.json           # Sample cookie file
├── data/
│   ├── cookies/                   # Cookie JSON files (gitignored)
│   ├── hmac-key.bin               # HMAC key (gitignored)
│   └── health.json                # Daemon health status (gitignored)
├── config.example.yaml            # Template with safe defaults (committed)
├── Dockerfile
├── package.json
├── tsconfig.json
└── vitest.config.ts
```

---

## Task 1: Project Scaffolding

**Files:**
- Create: `services/data-collector/package.json`
- Create: `services/data-collector/tsconfig.json`
- Create: `services/data-collector/vitest.config.ts`
- Create: `services/data-collector/.gitignore`
- Modify: `pnpm-workspace.yaml` (already includes `services/*`)

- [ ] **Step 1: Create package.json**

```json
{
  "name": "@dissipate/data-collector",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "build": "tsc",
    "dev": "tsx src/main.ts",
    "collect": "tsx src/main.ts collect",
    "daemon": "tsx src/main.ts daemon",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "dependencies": {
    "playwright": "1.52.0",
    "commander": "13.1.0",
    "yaml": "2.7.1"
  },
  "devDependencies": {
    "typescript": "5.8.3",
    "tsx": "4.19.4",
    "vitest": "1.6.0",
    "@types/node": "22.15.19"
  }
}
```

- [ ] **Step 2: Create tsconfig.json**

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "dist",
    "rootDir": "src"
  },
  "include": ["src/**/*"]
}
```

- [ ] **Step 3: Create vitest.config.ts**

```typescript
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    pool: 'forks',
    testTimeout: 30_000,
  },
});
```

- [ ] **Step 4: Create .gitignore**

```
data/cookies/
data/hmac-key.bin
data/health.json
config.yaml
dist/
node_modules/
```

- [ ] **Step 5: Create config.example.yaml**

```yaml
api:
  baseUrl: "http://localhost:3000"
  collectorHash: "test-collector-dev-key-hash-64chars-xxxxxxxxxxxxxxxxxxxxxxxxxx"
  tier: 3

profiles:
  - name: "account-1"
    cookies: "data/cookies/account-1.json"

strategies:
  search:
    enabled: true
    queries:
      - "#disinformation"
      - "#propaganda"
    mode: "live"
    maxScrolls: 50

  userTimeline:
    enabled: true
    handles:
      - "BBCBreaking"
    includeReplies: true
    maxScrolls: 30

  homeFeed:
    enabled: true
    feed: "latest"
    maxScrolls: 40

  threadExpansion:
    enabled: true
    maxDepth: 10

timing:
  scrollDelayMs: [2000, 5000]
  navigationDelayMs: [5000, 15000]
  profileRotationMin: 30
  sessionMaxMin: 120
  cooldownMin: 10
  idleTimeoutMs: 10000

daemon:
  healthFile: "data/health.json"
  backoffMin: 15
  maxConsecutive429: 3
```

- [ ] **Step 6: Create data directories**

Run: `mkdir -p services/data-collector/data/cookies`

- [ ] **Step 7: Install dependencies**

Run: `cd services/data-collector && pnpm install`

- [ ] **Step 8: Verify TypeScript compiles**

Run: `cd services/data-collector && pnpm build`

Expected: Clean compilation (no source files yet, should succeed with empty output).

- [ ] **Step 9: Commit**

```bash
git add services/data-collector/
git commit -m "chore: scaffold data-collector service"
```

---

## Task 2: Configuration Loader

**Files:**
- Create: `services/data-collector/src/config/config.ts`
- Create: `services/data-collector/tests/config.test.ts`

- [ ] **Step 1: Write the failing test**

Create `services/data-collector/tests/config.test.ts`:

```typescript
import { describe, it, expect, afterEach } from 'vitest';
import { loadConfig } from '../src/config/config.js';
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

describe('loadConfig', () => {
  const tmpDir = join(tmpdir(), 'data-collector-test-config');

  function writeYaml(content: string): string {
    mkdirSync(tmpDir, { recursive: true });
    const path = join(tmpDir, 'config.yaml');
    writeFileSync(path, content, 'utf-8');
    return path;
  }

  afterEach(() => {
    rmSync(tmpDir, { recursive: true, force: true });
  });

  it('loads a valid config file', () => {
    const path = writeYaml(`
api:
  baseUrl: "http://localhost:3000"
  collectorHash: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
  tier: 3
profiles:
  - name: "test"
    cookies: "data/cookies/test.json"
strategies:
  search:
    enabled: true
    queries: ["#test"]
    mode: "live"
    maxScrolls: 10
  userTimeline:
    enabled: false
    handles: []
    includeReplies: false
    maxScrolls: 30
  homeFeed:
    enabled: false
    feed: "latest"
    maxScrolls: 40
  threadExpansion:
    enabled: false
    maxDepth: 10
timing:
  scrollDelayMs: [2000, 5000]
  navigationDelayMs: [5000, 15000]
  profileRotationMin: 30
  sessionMaxMin: 120
  cooldownMin: 10
  idleTimeoutMs: 10000
daemon:
  healthFile: "data/health.json"
  backoffMin: 15
  maxConsecutive429: 3
`);

    const config = loadConfig(path);
    expect(config.api.baseUrl).toBe('http://localhost:3000');
    expect(config.api.collectorHash).toHaveLength(64);
    expect(config.profiles).toHaveLength(1);
    expect(config.profiles[0].name).toBe('test');
    expect(config.strategies.search.enabled).toBe(true);
    expect(config.strategies.search.queries).toEqual(['#test']);
    expect(config.timing.scrollDelayMs).toEqual([2000, 5000]);
  });

  it('throws on missing file', () => {
    expect(() => loadConfig('/nonexistent/config.yaml')).toThrow();
  });

  it('throws on missing required fields', () => {
    const path = writeYaml(`
api:
  baseUrl: "http://localhost:3000"
`);
    expect(() => loadConfig(path)).toThrow();
  });

  it('throws on invalid collectorHash length', () => {
    const path = writeYaml(`
api:
  baseUrl: "http://localhost:3000"
  collectorHash: "tooshort"
  tier: 3
profiles:
  - name: "test"
    cookies: "data/cookies/test.json"
strategies:
  search:
    enabled: false
    queries: []
    mode: "live"
    maxScrolls: 50
  userTimeline:
    enabled: false
    handles: []
    includeReplies: false
    maxScrolls: 30
  homeFeed:
    enabled: false
    feed: "latest"
    maxScrolls: 40
  threadExpansion:
    enabled: false
    maxDepth: 10
timing:
  scrollDelayMs: [2000, 5000]
  navigationDelayMs: [5000, 15000]
  profileRotationMin: 30
  sessionMaxMin: 120
  cooldownMin: 10
  idleTimeoutMs: 10000
daemon:
  healthFile: "data/health.json"
  backoffMin: 15
  maxConsecutive429: 3
`);
    expect(() => loadConfig(path)).toThrow(/collectorHash/);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd services/data-collector && pnpm test -- tests/config.test.ts`

Expected: FAIL — module `../src/config/config.js` not found.

- [ ] **Step 3: Write the implementation**

Create `services/data-collector/src/config/config.ts`:

```typescript
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';

export interface ProfileConfig {
  name: string;
  cookies: string;
}

export interface SearchStrategyConfig {
  enabled: boolean;
  queries: string[];
  mode: 'live' | 'top';
  maxScrolls: number;
}

export interface UserTimelineStrategyConfig {
  enabled: boolean;
  handles: string[];
  includeReplies: boolean;
  maxScrolls: number;
}

export interface HomeFeedStrategyConfig {
  enabled: boolean;
  feed: 'latest' | 'foryou';
  maxScrolls: number;
}

export interface ThreadExpansionStrategyConfig {
  enabled: boolean;
  maxDepth: number;
}

export interface StrategiesConfig {
  search: SearchStrategyConfig;
  userTimeline: UserTimelineStrategyConfig;
  homeFeed: HomeFeedStrategyConfig;
  threadExpansion: ThreadExpansionStrategyConfig;
}

export interface TimingConfig {
  scrollDelayMs: [number, number];
  navigationDelayMs: [number, number];
  profileRotationMin: number;
  sessionMaxMin: number;
  cooldownMin: number;
  idleTimeoutMs: number;
}

export interface DaemonConfig {
  healthFile: string;
  backoffMin: number;
  maxConsecutive429: number;
}

export interface ApiConfig {
  baseUrl: string;
  collectorHash: string;
  tier: number;
}

export interface CollectorConfig {
  api: ApiConfig;
  profiles: ProfileConfig[];
  strategies: StrategiesConfig;
  timing: TimingConfig;
  daemon: DaemonConfig;
}

const HEX_64 = /^[0-9a-f]{64}$/;

export function loadConfig(path: string): CollectorConfig {
  let raw: string;
  try {
    raw = readFileSync(path, 'utf-8');
  } catch {
    throw new Error(`Config file not found: ${path}`);
  }

  const parsed = parse(raw) as Record<string, unknown>;

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Config file is empty or invalid YAML');
  }

  const api = parsed.api as ApiConfig | undefined;
  if (!api?.baseUrl || !api?.collectorHash || !api?.tier) {
    throw new Error('Missing required api config (baseUrl, collectorHash, tier)');
  }

  if (!HEX_64.test(api.collectorHash)) {
    throw new Error('api.collectorHash must be exactly 64 lowercase hex characters');
  }

  const profiles = parsed.profiles as ProfileConfig[] | undefined;
  if (!profiles || !Array.isArray(profiles) || profiles.length === 0) {
    throw new Error('At least one profile is required');
  }

  for (const p of profiles) {
    if (!p.name || !p.cookies) {
      throw new Error(`Profile missing name or cookies path: ${JSON.stringify(p)}`);
    }
  }

  const strategies = parsed.strategies as StrategiesConfig | undefined;
  if (!strategies) {
    throw new Error('Missing strategies config');
  }

  const timing = parsed.timing as TimingConfig | undefined;
  if (!timing) {
    throw new Error('Missing timing config');
  }

  const daemon = parsed.daemon as DaemonConfig | undefined;
  if (!daemon) {
    throw new Error('Missing daemon config');
  }

  return { api, profiles, strategies, timing, daemon };
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd services/data-collector && pnpm test -- tests/config.test.ts`

Expected: All 4 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add services/data-collector/src/config/ services/data-collector/tests/config.test.ts
git commit -m "feat(data-collector): add YAML config loader with validation"
```

---

## Task 3: Pseudonymizer (Crypto Module)

**Files:**
- Create: `services/data-collector/src/pipeline/pseudonymizer.ts`
- Create: `services/data-collector/tests/pseudonymizer.test.ts`

This is the most critical module — it must produce identical output to the extension's `hmac.ts` for the same inputs.

- [ ] **Step 1: Write the failing test**

Create `services/data-collector/tests/pseudonymizer.test.ts`:

```typescript
import { describe, it, expect, beforeAll } from 'vitest';
import {
  generateHmacKey,
  importHmacKey,
  hmacHex,
  sha256Hex,
  exportKeyBytes,
} from '../src/pipeline/pseudonymizer.js';

describe('pseudonymizer', () => {
  describe('sha256Hex', () => {
    it('produces a 64-char lowercase hex string', () => {
      const hash = sha256Hex('hello world');
      expect(hash).toHaveLength(64);
      expect(hash).toMatch(/^[0-9a-f]{64}$/);
    });

    it('is deterministic', () => {
      expect(sha256Hex('test')).toBe(sha256Hex('test'));
    });

    it('matches known SHA-256 output', () => {
      // SHA-256 of empty string
      expect(sha256Hex('')).toBe(
        'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      );
    });
  });

  describe('hmacHex', () => {
    let keyBytes: Buffer;

    beforeAll(() => {
      // Use a fixed key for deterministic tests
      keyBytes = Buffer.alloc(32, 0xab);
    });

    it('produces a 64-char lowercase hex string', () => {
      const result = hmacHex('hello', keyBytes);
      expect(result).toHaveLength(64);
      expect(result).toMatch(/^[0-9a-f]{64}$/);
    });

    it('is deterministic with same key', () => {
      expect(hmacHex('test', keyBytes)).toBe(hmacHex('test', keyBytes));
    });

    it('lowercases input before hashing', () => {
      expect(hmacHex('ABC', keyBytes)).toBe(hmacHex('abc', keyBytes));
    });

    it('produces different output for different inputs', () => {
      expect(hmacHex('a', keyBytes)).not.toBe(hmacHex('b', keyBytes));
    });

    it('produces different output for different keys', () => {
      const otherKey = Buffer.alloc(32, 0xcd);
      expect(hmacHex('test', keyBytes)).not.toBe(hmacHex('test', otherKey));
    });
  });

  describe('key management', () => {
    it('generates a 32-byte key', () => {
      const key = generateHmacKey();
      expect(key).toBeInstanceOf(Buffer);
      expect(key).toHaveLength(32);
    });

    it('exportKeyBytes and importHmacKey round-trip', () => {
      const original = generateHmacKey();
      const exported = exportKeyBytes(original);
      const reimported = importHmacKey(exported);
      expect(hmacHex('test', reimported)).toBe(hmacHex('test', original));
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd services/data-collector && pnpm test -- tests/pseudonymizer.test.ts`

Expected: FAIL — module not found.

- [ ] **Step 3: Write the implementation**

Create `services/data-collector/src/pipeline/pseudonymizer.ts`:

```typescript
import { createHmac, createHash, randomBytes } from 'node:crypto';

/**
 * HMAC-SHA256 with lowercase normalization.
 * Mirrors extension's hmacHex() from extension/src/shared/crypto/hmac.ts.
 * Input is lowercased before hashing to match extension behavior.
 */
export function hmacHex(data: string, key: Buffer): string {
  return createHmac('sha256', key)
    .update(data.toLowerCase())
    .digest('hex');
}

/**
 * Keyless SHA-256 hash.
 * Mirrors extension's sha256Hex() — used for text content hashing.
 */
export function sha256Hex(data: string): string {
  return createHash('sha256').update(data).digest('hex');
}

/** Generate a new 256-bit HMAC key using CSPRNG. */
export function generateHmacKey(): Buffer {
  return randomBytes(32);
}

/** Import raw key bytes into a Buffer for use with hmacHex. */
export function importHmacKey(bytes: Buffer): Buffer {
  if (bytes.length !== 32) {
    throw new Error(`HMAC key must be 32 bytes, got ${bytes.length}`);
  }
  return Buffer.from(bytes);
}

/** Export key bytes for persistence. */
export function exportKeyBytes(key: Buffer): Buffer {
  return Buffer.from(key);
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd services/data-collector && pnpm test -- tests/pseudonymizer.test.ts`

Expected: All 8 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add services/data-collector/src/pipeline/pseudonymizer.ts services/data-collector/tests/pseudonymizer.test.ts
git commit -m "feat(data-collector): add pseudonymizer module mirroring extension crypto"
```

---

## Task 4: GraphQL Response Parser

**Files:**
- Create: `services/data-collector/src/parser/tweet.parser.ts`
- Create: `services/data-collector/tests/tweet-parser.test.ts`
- Create: `services/data-collector/tests/fixtures/search-timeline.json`

This module extracts tweet objects from X's nested GraphQL response JSON.

- [ ] **Step 1: Create a realistic test fixture**

Create `services/data-collector/tests/fixtures/search-timeline.json`. This represents the structure of X's `SearchTimeline` GraphQL response. The fixture must be captured from a real response — save one from devtools while browsing X. The structure looks like:

```json
{
  "data": {
    "search_by_raw_query": {
      "search_timeline": {
        "timeline": {
          "instructions": [
            {
              "type": "TimelineAddEntries",
              "entries": [
                {
                  "entryId": "tweet-1234567890",
                  "sortIndex": "1234567890",
                  "content": {
                    "entryType": "TimelineTimelineItem",
                    "__typename": "TimelineTimelineItem",
                    "itemContent": {
                      "itemType": "TimelineTweet",
                      "__typename": "TimelineTweet",
                      "tweet_results": {
                        "result": {
                          "__typename": "Tweet",
                          "rest_id": "1234567890123456789",
                          "core": {
                            "user_results": {
                              "result": {
                                "__typename": "User",
                                "rest_id": "9876543210",
                                "legacy": {
                                  "screen_name": "testuser",
                                  "created_at": "Mon Jan 01 00:00:00 +0000 2020",
                                  "followers_count": 1500,
                                  "friends_count": 300
                                }
                              }
                            }
                          },
                          "legacy": {
                            "full_text": "This is a test tweet with #hashtag and a link https://t.co/abc123",
                            "created_at": "Mon May 19 12:00:00 +0000 2025",
                            "lang": "en",
                            "conversation_id_str": "1234567890123456789",
                            "in_reply_to_status_id_str": null,
                            "favorite_count": 42,
                            "retweet_count": 10,
                            "reply_count": 5,
                            "quote_count": 2,
                            "bookmark_count": 3,
                            "possibly_sensitive": false,
                            "entities": {
                              "hashtags": [
                                { "text": "hashtag" }
                              ],
                              "urls": [
                                {
                                  "url": "https://t.co/abc123",
                                  "expanded_url": "https://example.com/article"
                                }
                              ],
                              "media": [
                                {
                                  "media_key": "3_1234567890123456789",
                                  "type": "photo",
                                  "media_url_https": "https://pbs.twimg.com/media/test.jpg"
                                }
                              ]
                            },
                            "source": "<a href=\"https://mobile.twitter.com\" rel=\"nofollow\">Twitter for iPhone</a>"
                          },
                          "views": {
                            "count": "12500",
                            "state": "EnabledWithCount"
                          }
                        }
                      }
                    }
                  }
                },
                {
                  "entryId": "tweet-1234567890123456790",
                  "sortIndex": "1234567891",
                  "content": {
                    "entryType": "TimelineTimelineItem",
                    "__typename": "TimelineTimelineItem",
                    "itemContent": {
                      "itemType": "TimelineTweet",
                      "__typename": "TimelineTweet",
                      "tweet_results": {
                        "result": {
                          "__typename": "Tweet",
                          "rest_id": "1234567890123456790",
                          "core": {
                            "user_results": {
                              "result": {
                                "__typename": "User",
                                "rest_id": "1111111111",
                                "legacy": {
                                  "screen_name": "replyuser",
                                  "created_at": "Tue Mar 15 10:30:00 +0000 2022",
                                  "followers_count": 200,
                                  "friends_count": 150
                                }
                              }
                            }
                          },
                          "legacy": {
                            "full_text": "@testuser I agree with this take",
                            "created_at": "Mon May 19 12:05:00 +0000 2025",
                            "lang": "en",
                            "conversation_id_str": "1234567890123456789",
                            "in_reply_to_status_id_str": "1234567890123456789",
                            "favorite_count": 1,
                            "retweet_count": 0,
                            "reply_count": 0,
                            "quote_count": 0,
                            "bookmark_count": 0,
                            "possibly_sensitive": false,
                            "entities": {
                              "hashtags": [],
                              "urls": [],
                              "media": []
                            },
                            "source": "<a href=\"https://mobile.twitter.com\" rel=\"nofollow\">Twitter Web App</a>"
                          },
                          "views": {
                            "count": "500",
                            "state": "EnabledWithCount"
                          }
                        }
                      }
                    }
                  }
                },
                {
                  "entryId": "cursor-bottom-1234567892",
                  "sortIndex": "1234567892",
                  "content": {
                    "entryType": "TimelineTimelineCursor",
                    "__typename": "TimelineTimelineCursor",
                    "value": "scroll:cursor_value_here",
                    "cursorType": "Bottom"
                  }
                }
              ]
            }
          ]
        }
      }
    }
  }
}
```

- [ ] **Step 2: Write the failing test**

Create `services/data-collector/tests/tweet-parser.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  parseTweetsFromResponse,
  type RawTweet,
  type GraphQLEndpoint,
} from '../src/parser/tweet.parser.js';

function loadFixture(name: string): unknown {
  const raw = readFileSync(join(__dirname, 'fixtures', name), 'utf-8');
  return JSON.parse(raw);
}

describe('parseTweetsFromResponse', () => {
  it('extracts tweets from SearchTimeline response', () => {
    const data = loadFixture('search-timeline.json');
    const tweets = parseTweetsFromResponse(data, 'SearchTimeline');

    expect(tweets).toHaveLength(2);

    const first = tweets[0];
    expect(first.restId).toBe('1234567890123456789');
    expect(first.authorRestId).toBe('9876543210');
    expect(first.fullText).toBe(
      'This is a test tweet with #hashtag and a link https://t.co/abc123',
    );
    expect(first.createdAt).toBe('Mon May 19 12:00:00 +0000 2025');
    expect(first.lang).toBe('en');
    expect(first.conversationId).toBe('1234567890123456789');
    expect(first.inReplyToStatusId).toBeNull();
    expect(first.favoriteCount).toBe(42);
    expect(first.retweetCount).toBe(10);
    expect(first.replyCount).toBe(5);
    expect(first.quoteCount).toBe(2);
    expect(first.bookmarkCount).toBe(3);
    expect(first.viewCount).toBe(12500);
    expect(first.possiblySensitive).toBe(false);
    expect(first.hashtags).toEqual(['hashtag']);
    expect(first.urls).toEqual(['https://example.com/article']);
    expect(first.mediaKeys).toEqual(['3_1234567890123456789']);
    expect(first.mediaCount).toBe(1);
    expect(first.sourceApp).toBe('Twitter for iPhone');
    expect(first.authorScreenName).toBe('testuser');
    expect(first.authorCreatedAt).toBe('Mon Jan 01 00:00:00 +0000 2020');
    expect(first.authorFollowers).toBe(1500);
    expect(first.authorFollowing).toBe(300);
  });

  it('detects reply obs_type via in_reply_to_status_id_str', () => {
    const data = loadFixture('search-timeline.json');
    const tweets = parseTweetsFromResponse(data, 'SearchTimeline');

    const reply = tweets[1];
    expect(reply.inReplyToStatusId).toBe('1234567890123456789');
    expect(reply.obsType).toBe('reply');
  });

  it('detects post obs_type when not a reply/repost/quote', () => {
    const data = loadFixture('search-timeline.json');
    const tweets = parseTweetsFromResponse(data, 'SearchTimeline');

    expect(tweets[0].obsType).toBe('post');
  });

  it('skips cursor entries and non-tweet items', () => {
    const data = loadFixture('search-timeline.json');
    const tweets = parseTweetsFromResponse(data, 'SearchTimeline');

    // Fixture has 2 tweets + 1 cursor entry = 3 entries, should get 2 tweets
    expect(tweets).toHaveLength(2);
  });

  it('returns empty array for empty response', () => {
    const tweets = parseTweetsFromResponse({}, 'SearchTimeline');
    expect(tweets).toEqual([]);
  });

  it('strips HTML from source field', () => {
    const data = loadFixture('search-timeline.json');
    const tweets = parseTweetsFromResponse(data, 'SearchTimeline');

    expect(tweets[0].sourceApp).toBe('Twitter for iPhone');
    expect(tweets[1].sourceApp).toBe('Twitter Web App');
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `cd services/data-collector && pnpm test -- tests/tweet-parser.test.ts`

Expected: FAIL — module not found.

- [ ] **Step 4: Write the implementation**

Create `services/data-collector/src/parser/tweet.parser.ts`:

```typescript
export type GraphQLEndpoint =
  | 'SearchTimeline'
  | 'UserTweets'
  | 'UserTweetsAndReplies'
  | 'HomeTimeline'
  | 'HomeLatestTimeline'
  | 'TweetDetail';

export type ObsType = 'post' | 'reply' | 'repost' | 'quote';

export interface RawTweet {
  restId: string;
  authorRestId: string;
  authorScreenName: string;
  authorCreatedAt: string;
  authorFollowers: number;
  authorFollowing: number;
  fullText: string;
  createdAt: string;
  lang: string;
  conversationId: string | null;
  inReplyToStatusId: string | null;
  repostOfId: string | null;
  favoriteCount: number;
  retweetCount: number;
  replyCount: number;
  quoteCount: number;
  bookmarkCount: number;
  viewCount: number;
  possiblySensitive: boolean;
  hashtags: string[];
  urls: string[];
  mediaKeys: string[];
  mediaCount: number;
  sourceApp: string;
  obsType: ObsType;
}

/** Response path resolvers for each endpoint type. */
const TIMELINE_RESOLVERS: Record<GraphQLEndpoint, (data: any) => any> = {
  SearchTimeline: (d) =>
    d?.data?.search_by_raw_query?.search_timeline?.timeline,
  UserTweets: (d) => d?.data?.user?.result?.timeline_v2?.timeline,
  UserTweetsAndReplies: (d) => d?.data?.user?.result?.timeline_v2?.timeline,
  HomeTimeline: (d) => d?.data?.home?.home_timeline_urt,
  HomeLatestTimeline: (d) => d?.data?.home?.home_timeline_urt,
  TweetDetail: (d) =>
    d?.data?.threaded_conversation_with_injections_v2,
};

function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, '').trim();
}

function extractTweetResult(entry: any): any | null {
  const content = entry?.content;
  if (!content) return null;

  // Standard timeline item
  if (content.itemContent?.tweet_results?.result) {
    return content.itemContent.tweet_results.result;
  }

  // TweetDetail conversation entries
  if (content.tweetResult?.result) {
    return content.tweetResult.result;
  }

  return null;
}

function parseOneTweet(result: any): RawTweet | null {
  // Handle TweetWithVisibilityResults wrapper
  if (result.__typename === 'TweetWithVisibilityResults') {
    result = result.tweet;
  }

  if (result.__typename !== 'Tweet') return null;

  const legacy = result.legacy;
  if (!legacy) return null;

  const userResult = result.core?.user_results?.result;
  const userLegacy = userResult?.legacy;
  if (!userResult || !userLegacy) return null;

  const entities = legacy.entities ?? {};
  const hashtags = (entities.hashtags ?? []).map((h: any) => h.text);
  const urls = (entities.urls ?? []).map((u: any) => u.expanded_url);
  const media = entities.media ?? [];
  const mediaKeys = media.map((m: any) => m.media_key).filter(Boolean);

  // Get full text — prefer note_tweet for long-form posts
  const fullText =
    result.note_tweet?.note_tweet_results?.result?.text ?? legacy.full_text ?? '';

  // Determine obs_type
  const retweetedResult = legacy.retweeted_status_result?.result;
  const quotedResult = result.quoted_status_result?.result;
  let obsType: ObsType = 'post';
  let repostOfId: string | null = null;

  if (retweetedResult) {
    obsType = 'repost';
    repostOfId = retweetedResult.rest_id ?? null;
  } else if (quotedResult) {
    obsType = 'quote';
  } else if (legacy.in_reply_to_status_id_str) {
    obsType = 'reply';
  }

  return {
    restId: result.rest_id,
    authorRestId: userResult.rest_id,
    authorScreenName: userLegacy.screen_name,
    authorCreatedAt: userLegacy.created_at,
    authorFollowers: userLegacy.followers_count ?? 0,
    authorFollowing: userLegacy.friends_count ?? 0,
    fullText,
    createdAt: legacy.created_at,
    lang: legacy.lang ?? 'und',
    conversationId: legacy.conversation_id_str ?? null,
    inReplyToStatusId: legacy.in_reply_to_status_id_str ?? null,
    repostOfId,
    favoriteCount: legacy.favorite_count ?? 0,
    retweetCount: legacy.retweet_count ?? 0,
    replyCount: legacy.reply_count ?? 0,
    quoteCount: legacy.quote_count ?? 0,
    bookmarkCount: legacy.bookmark_count ?? 0,
    viewCount: parseInt(result.views?.count ?? '0', 10) || 0,
    possiblySensitive: legacy.possibly_sensitive ?? false,
    hashtags,
    urls,
    mediaKeys,
    mediaCount: media.length,
    sourceApp: legacy.source ? stripHtml(legacy.source) : '',
    obsType,
  };
}

/**
 * Parse tweet objects from an X GraphQL response.
 * Returns an array of RawTweet objects extracted from the timeline entries.
 */
export function parseTweetsFromResponse(
  responseJson: unknown,
  endpoint: GraphQLEndpoint,
): RawTweet[] {
  const resolver = TIMELINE_RESOLVERS[endpoint];
  const timeline = resolver(responseJson);
  if (!timeline) return [];

  const instructions = timeline.instructions ?? [];
  const tweets: RawTweet[] = [];

  for (const instruction of instructions) {
    // TimelineAddEntries
    const entries = instruction.entries ?? [];
    for (const entry of entries) {
      const result = extractTweetResult(entry);
      if (!result) continue;

      const tweet = parseOneTweet(result);
      if (tweet) tweets.push(tweet);

      // Also extract quoted tweets recursively
      const quotedResult = result.quoted_status_result?.result;
      if (quotedResult) {
        const quotedTweet = parseOneTweet(quotedResult);
        if (quotedTweet) tweets.push(quotedTweet);
      }
    }

    // TimelineAddToModule (used in some search results)
    const moduleItems = instruction.moduleItems ?? [];
    for (const item of moduleItems) {
      const result = item?.item?.itemContent?.tweet_results?.result;
      if (!result) continue;
      const tweet = parseOneTweet(result);
      if (tweet) tweets.push(tweet);
    }
  }

  return tweets;
}
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `cd services/data-collector && pnpm test -- tests/tweet-parser.test.ts`

Expected: All 6 tests PASS.

- [ ] **Step 6: Commit**

```bash
git add services/data-collector/src/parser/ services/data-collector/tests/tweet-parser.test.ts services/data-collector/tests/fixtures/
git commit -m "feat(data-collector): add GraphQL response parser for tweet extraction"
```

---

## Task 5: Observation Mapper

**Files:**
- Create: `services/data-collector/src/pipeline/mapper.ts`
- Create: `services/data-collector/tests/mapper.test.ts`

Maps `RawTweet` to `ObservationItemDto` with pseudonymization applied.

- [ ] **Step 1: Write the failing test**

Create `services/data-collector/tests/mapper.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { mapTweetToObservation, type ObservationItemDto } from '../src/pipeline/mapper.js';
import { hmacHex, sha256Hex } from '../src/pipeline/pseudonymizer.js';
import type { RawTweet } from '../src/parser/tweet.parser.js';

const TEST_KEY = Buffer.alloc(32, 0xab);

function makeTweet(overrides: Partial<RawTweet> = {}): RawTweet {
  return {
    restId: '1234567890123456789',
    authorRestId: '9876543210',
    authorScreenName: 'testuser',
    authorCreatedAt: 'Mon Jan 01 00:00:00 +0000 2020',
    authorFollowers: 1500,
    authorFollowing: 300,
    fullText: 'This is a test tweet with #hashtag',
    createdAt: 'Mon May 19 12:00:00 +0000 2025',
    lang: 'en',
    conversationId: '1234567890123456789',
    inReplyToStatusId: null,
    repostOfId: null,
    favoriteCount: 42,
    retweetCount: 10,
    replyCount: 5,
    quoteCount: 2,
    bookmarkCount: 3,
    viewCount: 12500,
    possiblySensitive: false,
    hashtags: ['hashtag'],
    urls: [],
    mediaKeys: [],
    mediaCount: 0,
    sourceApp: 'Twitter for iPhone',
    obsType: 'post',
    ...overrides,
  };
}

describe('mapTweetToObservation', () => {
  it('maps a post tweet to ObservationItemDto', () => {
    const tweet = makeTweet();
    const dto = mapTweetToObservation(tweet, TEST_KEY, 3);

    expect(dto.platform).toBe('x_twitter');
    expect(dto.platform_post_id).toBe(hmacHex('1234567890123456789', TEST_KEY));
    expect(dto.platform_post_id).toHaveLength(64);
    expect(dto.platform_author_id).toBe(hmacHex('9876543210', TEST_KEY));
    expect(dto.obs_type).toBe('post');
    expect(dto.dp_epsilon).toBe(0.5);
    expect(dto.text_hash).toBe(sha256Hex('This is a test tweet with #hashtag'));
    expect(dto.text_length).toBe(34);
    expect(dto.language).toBe('en');
    expect(dto.likes).toBe(42);
    expect(dto.reposts).toBe(10);
    expect(dto.replies).toBe(5);
    expect(dto.quotes).toBe(2);
    expect(dto.bookmarks).toBe(3);
    expect(dto.views).toBe(12500);
    expect(dto.hashtags).toEqual(['hashtag']);
    expect(dto.has_url).toBe(false);
    expect(dto.has_media).toBe(false);
    expect(dto.media_count).toBe(0);
    expect(dto.source_app).toBe('Twitter for iPhone');
    expect(dto.followers).toBe(1500);
    expect(dto.following).toBe(300);
    expect(dto.possibly_sensitive).toBe(false);
  });

  it('includes text_excerpt only for tier 3', () => {
    const tweet = makeTweet();

    const tier3 = mapTweetToObservation(tweet, TEST_KEY, 3);
    expect(tier3.text_excerpt).toBe('This is a test tweet with #hashtag');

    const tier2 = mapTweetToObservation(tweet, TEST_KEY, 2);
    expect(tier2.text_excerpt).toBeUndefined();
  });

  it('truncates text_excerpt to 280 chars', () => {
    const longText = 'a'.repeat(500);
    const tweet = makeTweet({ fullText: longText });
    const dto = mapTweetToObservation(tweet, TEST_KEY, 3);
    expect(dto.text_excerpt).toHaveLength(280);
    expect(dto.text_length).toBe(500);
  });

  it('hashes URLs with HMAC', () => {
    const tweet = makeTweet({ urls: ['https://example.com'], mediaCount: 0 });
    const dto = mapTweetToObservation(tweet, TEST_KEY, 3);
    expect(dto.urls).toHaveLength(1);
    expect(dto.urls![0]).toBe(hmacHex('https://example.com', TEST_KEY));
    expect(dto.has_url).toBe(true);
  });

  it('hashes reply_to_id with HMAC when present', () => {
    const tweet = makeTweet({
      obsType: 'reply',
      inReplyToStatusId: '9999999999999999999',
    });
    const dto = mapTweetToObservation(tweet, TEST_KEY, 3);
    expect(dto.reply_to_id).toBe(hmacHex('9999999999999999999', TEST_KEY));
    expect(dto.obs_type).toBe('reply');
  });

  it('hashes repost_of_id with HMAC when present', () => {
    const tweet = makeTweet({
      obsType: 'repost',
      repostOfId: '8888888888888888888',
    });
    const dto = mapTweetToObservation(tweet, TEST_KEY, 3);
    expect(dto.repost_of_id).toBe(hmacHex('8888888888888888888', TEST_KEY));
    expect(dto.obs_type).toBe('repost');
  });

  it('parses X date format to ISO 8601', () => {
    const tweet = makeTweet({ createdAt: 'Mon May 19 12:00:00 +0000 2025' });
    const dto = mapTweetToObservation(tweet, TEST_KEY, 3);
    expect(dto.observed_at).toBe('2025-05-19T12:00:00.000Z');
  });

  it('parses account_creation_date to ISO 8601', () => {
    const tweet = makeTweet({
      authorCreatedAt: 'Mon Jan 01 00:00:00 +0000 2020',
    });
    const dto = mapTweetToObservation(tweet, TEST_KEY, 3);
    expect(dto.account_creation_date).toBe('2020-01-01T00:00:00.000Z');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd services/data-collector && pnpm test -- tests/mapper.test.ts`

Expected: FAIL — module not found.

- [ ] **Step 3: Write the implementation**

Create `services/data-collector/src/pipeline/mapper.ts`:

```typescript
import type { RawTweet } from '../parser/tweet.parser.js';
import { hmacHex, sha256Hex } from './pseudonymizer.js';

const DEFAULT_DP_EPSILON = 0.5;

export interface ObservationItemDto {
  platform: 'x_twitter';
  platform_post_id: string;
  platform_author_id: string;
  observed_at: string;
  obs_type: string;
  dp_epsilon: number;
  text_hash: string;
  text_length: number;
  text_excerpt?: string;
  language: string;
  likes: number;
  reposts: number;
  replies: number;
  quotes: number;
  views: number;
  bookmarks: number;
  hashtags: string[];
  urls?: string[];
  has_url: boolean;
  has_media: boolean;
  media_count: number;
  media_keys?: string[];
  reply_to_id?: string;
  repost_of_id?: string;
  conversation_id?: string;
  possibly_sensitive: boolean;
  account_creation_date?: string;
  followers: number;
  following: number;
  source_app: string;
  cascade_depth?: number;
}

/**
 * Parse X's date format: "Mon May 19 12:00:00 +0000 2025"
 * Returns ISO 8601 string.
 */
function parseXDate(dateStr: string): string {
  return new Date(dateStr).toISOString();
}

/**
 * Map a RawTweet to an ObservationItemDto with pseudonymization applied.
 * Mirrors the extension's uploadToApi() mapping logic.
 */
export function mapTweetToObservation(
  tweet: RawTweet,
  hmacKey: Buffer,
  tier: number,
): ObservationItemDto {
  const dto: ObservationItemDto = {
    platform: 'x_twitter',
    platform_post_id: hmacHex(tweet.restId, hmacKey),
    platform_author_id: hmacHex(tweet.authorRestId, hmacKey),
    observed_at: parseXDate(tweet.createdAt),
    obs_type: tweet.obsType,
    dp_epsilon: DEFAULT_DP_EPSILON,
    text_hash: sha256Hex(tweet.fullText),
    text_length: tweet.fullText.length,
    language: tweet.lang,
    likes: tweet.favoriteCount,
    reposts: tweet.retweetCount,
    replies: tweet.replyCount,
    quotes: tweet.quoteCount,
    views: tweet.viewCount,
    bookmarks: tweet.bookmarkCount,
    hashtags: tweet.hashtags,
    has_url: tweet.urls.length > 0,
    has_media: tweet.mediaCount > 0,
    media_count: tweet.mediaCount,
    possibly_sensitive: tweet.possiblySensitive,
    followers: tweet.authorFollowers,
    following: tweet.authorFollowing,
    source_app: tweet.sourceApp,
  };

  // Tier 3: include text excerpt for cognitive enrichment
  if (tier >= 3) {
    dto.text_excerpt = tweet.fullText.slice(0, 280);
  }

  // Hash URLs with HMAC
  if (tweet.urls.length > 0) {
    dto.urls = tweet.urls.map((url) => hmacHex(url, hmacKey));
  }

  // Hash reply_to_id
  if (tweet.inReplyToStatusId) {
    dto.reply_to_id = hmacHex(tweet.inReplyToStatusId, hmacKey);
  }

  // Hash repost_of_id
  if (tweet.repostOfId) {
    dto.repost_of_id = hmacHex(tweet.repostOfId, hmacKey);
  }

  // Conversation ID (not hashed — matches extension behavior)
  if (tweet.conversationId) {
    dto.conversation_id = tweet.conversationId;
  }

  // Media keys
  if (tweet.mediaKeys.length > 0) {
    dto.media_keys = tweet.mediaKeys;
  }

  // Account creation date
  if (tweet.authorCreatedAt) {
    dto.account_creation_date = parseXDate(tweet.authorCreatedAt);
  }

  return dto;
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd services/data-collector && pnpm test -- tests/mapper.test.ts`

Expected: All 9 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add services/data-collector/src/pipeline/mapper.ts services/data-collector/tests/mapper.test.ts
git commit -m "feat(data-collector): add observation mapper with pseudonymization"
```

---

## Task 6: API Uploader

**Files:**
- Create: `services/data-collector/src/pipeline/uploader.ts`
- Create: `services/data-collector/tests/uploader.test.ts`

Batches and POSTs observations to the API, with retry logic.

- [ ] **Step 1: Write the failing test**

Create `services/data-collector/tests/uploader.test.ts`:

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Uploader } from '../src/pipeline/uploader.js';
import type { ObservationItemDto } from '../src/pipeline/mapper.js';

function makeDto(overrides: Partial<ObservationItemDto> = {}): ObservationItemDto {
  return {
    platform: 'x_twitter',
    platform_post_id: 'a'.repeat(64),
    platform_author_id: 'b'.repeat(64),
    observed_at: '2025-05-19T12:00:00.000Z',
    obs_type: 'post',
    dp_epsilon: 0.5,
    text_hash: 'c'.repeat(64),
    text_length: 100,
    language: 'en',
    likes: 10,
    reposts: 5,
    replies: 2,
    quotes: 1,
    views: 1000,
    bookmarks: 0,
    hashtags: [],
    has_url: false,
    has_media: false,
    media_count: 0,
    possibly_sensitive: false,
    followers: 100,
    following: 50,
    source_app: 'Twitter Web App',
    ...overrides,
  };
}

describe('Uploader', () => {
  let mockFetch: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 202,
      json: () =>
        Promise.resolve({
          accepted: 1,
          rejected: 0,
          duplicates: 0,
          total: 1,
        }),
    });
  });

  it('sends a batch with correct headers and body', async () => {
    const uploader = new Uploader({
      baseUrl: 'http://localhost:3000',
      collectorHash: 'x'.repeat(64),
      tier: 3,
      batchSize: 10,
      fetchFn: mockFetch,
    });

    const dto = makeDto();
    await uploader.upload([dto]);

    expect(mockFetch).toHaveBeenCalledOnce();
    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe('http://localhost:3000/v1/observations/batch');
    expect(init.method).toBe('POST');
    expect(init.headers['Content-Type']).toBe('application/json');
    expect(init.headers['X-API-Key']).toBe('x'.repeat(64));

    const body = JSON.parse(init.body);
    expect(body.observations).toHaveLength(1);
    expect(body.extension_version).toBe('data-collector/0.1.0');
    expect(body.tier).toBe(3);
  });

  it('splits large arrays into batches of batchSize', async () => {
    const uploader = new Uploader({
      baseUrl: 'http://localhost:3000',
      collectorHash: 'x'.repeat(64),
      tier: 3,
      batchSize: 3,
      fetchFn: mockFetch,
    });

    const dtos = Array.from({ length: 7 }, () => makeDto());
    await uploader.upload(dtos);

    // 7 items / batch size 3 = 3 batches (3 + 3 + 1)
    expect(mockFetch).toHaveBeenCalledTimes(3);
  });

  it('retries on 429 with exponential backoff', async () => {
    let callCount = 0;
    const retryFetch = vi.fn().mockImplementation(() => {
      callCount++;
      if (callCount <= 2) {
        return Promise.resolve({
          ok: false,
          status: 429,
          text: () => Promise.resolve('Rate limited'),
        });
      }
      return Promise.resolve({
        ok: true,
        status: 202,
        json: () => Promise.resolve({ accepted: 1 }),
      });
    });

    const uploader = new Uploader({
      baseUrl: 'http://localhost:3000',
      collectorHash: 'x'.repeat(64),
      tier: 3,
      batchSize: 10,
      fetchFn: retryFetch,
      maxRetries: 3,
      baseRetryDelayMs: 10, // Fast for tests
    });

    await uploader.upload([makeDto()]);

    expect(retryFetch).toHaveBeenCalledTimes(3);
  });

  it('throws after exhausting retries', async () => {
    const failFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      text: () => Promise.resolve('Internal Server Error'),
    });

    const uploader = new Uploader({
      baseUrl: 'http://localhost:3000',
      collectorHash: 'x'.repeat(64),
      tier: 3,
      batchSize: 10,
      fetchFn: failFetch,
      maxRetries: 2,
      baseRetryDelayMs: 10,
    });

    await expect(uploader.upload([makeDto()])).rejects.toThrow(/500/);
    expect(failFetch).toHaveBeenCalledTimes(3); // 1 initial + 2 retries
  });

  it('does not retry on 400 (client error)', async () => {
    const failFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 400,
      text: () => Promise.resolve('Bad Request'),
    });

    const uploader = new Uploader({
      baseUrl: 'http://localhost:3000',
      collectorHash: 'x'.repeat(64),
      tier: 3,
      batchSize: 10,
      fetchFn: failFetch,
      maxRetries: 3,
      baseRetryDelayMs: 10,
    });

    await expect(uploader.upload([makeDto()])).rejects.toThrow(/400/);
    expect(failFetch).toHaveBeenCalledOnce(); // No retries
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd services/data-collector && pnpm test -- tests/uploader.test.ts`

Expected: FAIL — module not found.

- [ ] **Step 3: Write the implementation**

Create `services/data-collector/src/pipeline/uploader.ts`:

```typescript
import type { ObservationItemDto } from './mapper.js';

const EXTENSION_VERSION = 'data-collector/0.1.0';

export interface UploaderOptions {
  baseUrl: string;
  collectorHash: string;
  tier: number;
  batchSize: number;
  fetchFn?: typeof fetch;
  maxRetries?: number;
  baseRetryDelayMs?: number;
}

export class Uploader {
  private readonly baseUrl: string;
  private readonly collectorHash: string;
  private readonly tier: number;
  private readonly batchSize: number;
  private readonly fetchFn: typeof fetch;
  private readonly maxRetries: number;
  private readonly baseRetryDelayMs: number;

  constructor(opts: UploaderOptions) {
    this.baseUrl = opts.baseUrl;
    this.collectorHash = opts.collectorHash;
    this.tier = opts.tier;
    this.batchSize = opts.batchSize;
    this.fetchFn = opts.fetchFn ?? fetch;
    this.maxRetries = opts.maxRetries ?? 3;
    this.baseRetryDelayMs = opts.baseRetryDelayMs ?? 1000;
  }

  async upload(observations: ObservationItemDto[]): Promise<void> {
    for (let i = 0; i < observations.length; i += this.batchSize) {
      const batch = observations.slice(i, i + this.batchSize);
      await this.sendBatch(batch);
    }
  }

  private async sendBatch(batch: ObservationItemDto[]): Promise<void> {
    const url = `${this.baseUrl}/v1/observations/batch`;
    const body = JSON.stringify({
      observations: batch,
      extension_version: EXTENSION_VERSION,
      tier: this.tier,
    });

    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      if (attempt > 0) {
        const delay = this.baseRetryDelayMs * 2 ** (attempt - 1);
        await new Promise((r) => setTimeout(r, delay));
      }

      const response = await this.fetchFn(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': this.collectorHash,
        },
        body,
      });

      if (response.ok) return;

      const text = await response.text().catch(() => '');
      lastError = new Error(`API ${response.status}: ${text}`);

      // Don't retry client errors (4xx except 429)
      if (response.status >= 400 && response.status < 500 && response.status !== 429) {
        throw lastError;
      }
    }

    throw lastError!;
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd services/data-collector && pnpm test -- tests/uploader.test.ts`

Expected: All 5 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add services/data-collector/src/pipeline/uploader.ts services/data-collector/tests/uploader.test.ts
git commit -m "feat(data-collector): add API uploader with batching and retry"
```

---

## Task 7: Browser Session Manager

**Files:**
- Create: `services/data-collector/src/browser/session.ts`
- Create: `services/data-collector/tests/session.test.ts`

Manages Playwright browser context with cookie injection and profile rotation.

- [ ] **Step 1: Write the failing test**

Create `services/data-collector/tests/session.test.ts`:

```typescript
import { describe, it, expect, afterEach } from 'vitest';
import { SessionManager, type SessionProfile } from '../src/browser/session.js';
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const tmpDir = join(tmpdir(), 'data-collector-test-session');

function writeCookieFile(name: string, cookies: unknown[]): string {
  mkdirSync(tmpDir, { recursive: true });
  const path = join(tmpDir, `${name}.json`);
  writeFileSync(path, JSON.stringify(cookies), 'utf-8');
  return path;
}

afterEach(() => {
  rmSync(tmpDir, { recursive: true, force: true });
});

describe('SessionManager', () => {
  it('loads cookies from a profile file', () => {
    const cookiePath = writeCookieFile('test', [
      {
        name: 'auth_token',
        value: 'abc123',
        domain: '.x.com',
        path: '/',
        secure: true,
        httpOnly: true,
        sameSite: 'None',
      },
    ]);

    const manager = new SessionManager();
    const cookies = manager.loadCookies(cookiePath);

    expect(cookies).toHaveLength(1);
    expect(cookies[0].name).toBe('auth_token');
    expect(cookies[0].value).toBe('abc123');
    expect(cookies[0].domain).toBe('.x.com');
  });

  it('throws on missing cookie file', () => {
    const manager = new SessionManager();
    expect(() => manager.loadCookies('/nonexistent/cookies.json')).toThrow();
  });

  it('throws on invalid JSON in cookie file', () => {
    const cookiePath = writeCookieFile('invalid', []);
    writeFileSync(cookiePath, 'not json', 'utf-8');
    const manager = new SessionManager();
    expect(() => manager.loadCookies(cookiePath)).toThrow();
  });

  it('validates cookie objects have required fields', () => {
    const cookiePath = writeCookieFile('bad', [{ name: 'x' }]);
    const manager = new SessionManager();
    expect(() => manager.loadCookies(cookiePath)).toThrow(/value/);
  });

  it('generates random viewport within range', () => {
    const manager = new SessionManager();
    const vp = manager.randomViewport(1280, 1920);

    expect(vp.width).toBeGreaterThanOrEqual(1280);
    expect(vp.width).toBeLessThanOrEqual(1920);
    expect(vp.height).toBeGreaterThanOrEqual(720);
    expect(vp.height).toBeLessThanOrEqual(1080);
  });

  it('picks the next profile in round-robin order', () => {
    const profiles: SessionProfile[] = [
      { name: 'a', cookies: '/a.json', stale: false },
      { name: 'b', cookies: '/b.json', stale: false },
      { name: 'c', cookies: '/c.json', stale: false },
    ];

    const manager = new SessionManager();
    expect(manager.nextProfile(profiles, -1)).toBe(0);
    expect(manager.nextProfile(profiles, 0)).toBe(1);
    expect(manager.nextProfile(profiles, 1)).toBe(2);
    expect(manager.nextProfile(profiles, 2)).toBe(0); // wraps
  });

  it('skips stale profiles in rotation', () => {
    const profiles: SessionProfile[] = [
      { name: 'a', cookies: '/a.json', stale: false },
      { name: 'b', cookies: '/b.json', stale: true },
      { name: 'c', cookies: '/c.json', stale: false },
    ];

    const manager = new SessionManager();
    expect(manager.nextProfile(profiles, 0)).toBe(2); // skips b
    expect(manager.nextProfile(profiles, 2)).toBe(0); // wraps, skips b
  });

  it('returns -1 when all profiles are stale', () => {
    const profiles: SessionProfile[] = [
      { name: 'a', cookies: '/a.json', stale: true },
      { name: 'b', cookies: '/b.json', stale: true },
    ];

    const manager = new SessionManager();
    expect(manager.nextProfile(profiles, -1)).toBe(-1);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd services/data-collector && pnpm test -- tests/session.test.ts`

Expected: FAIL — module not found.

- [ ] **Step 3: Write the implementation**

Create `services/data-collector/src/browser/session.ts`:

```typescript
import { readFileSync } from 'node:fs';
import type { BrowserContext, Browser, Cookie } from 'playwright';

export interface SessionProfile {
  name: string;
  cookies: string;
  stale: boolean;
}

export interface Viewport {
  width: number;
  height: number;
}

export class SessionManager {
  /**
   * Load and validate cookies from a JSON file.
   * Expected format: array of Playwright Cookie objects.
   */
  loadCookies(path: string): Cookie[] {
    let raw: string;
    try {
      raw = readFileSync(path, 'utf-8');
    } catch {
      throw new Error(`Cookie file not found: ${path}`);
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error(`Invalid JSON in cookie file: ${path}`);
    }

    if (!Array.isArray(parsed)) {
      throw new Error(`Cookie file must contain a JSON array: ${path}`);
    }

    for (const cookie of parsed) {
      if (!cookie.name || !cookie.value) {
        throw new Error(
          `Cookie missing required fields (name, value): ${JSON.stringify(cookie)}`,
        );
      }
      if (!cookie.domain) {
        throw new Error(
          `Cookie missing required field (domain): ${JSON.stringify(cookie)}`,
        );
      }
    }

    return parsed as Cookie[];
  }

  /** Generate a random viewport within the given width range. */
  randomViewport(minWidth: number, maxWidth: number): Viewport {
    const width =
      minWidth + Math.floor(Math.random() * (maxWidth - minWidth + 1));
    // Derive height from common aspect ratios (16:9 to 16:10)
    const aspectRatio = 0.5625 + Math.random() * 0.0625; // 9/16 to 10/16
    const height = Math.round(width * aspectRatio);
    return { width, height };
  }

  /**
   * Pick the next non-stale profile index in round-robin order.
   * Returns -1 if all profiles are stale.
   */
  nextProfile(profiles: SessionProfile[], currentIndex: number): number {
    const len = profiles.length;
    for (let i = 1; i <= len; i++) {
      const idx = (currentIndex + i) % len;
      if (!profiles[idx].stale) return idx;
    }
    return -1;
  }

  /**
   * Create a Playwright browser context with injected cookies and viewport.
   * Call this with a running browser instance.
   */
  async createContext(
    browser: Browser,
    cookies: Cookie[],
    viewport: Viewport,
  ): Promise<BrowserContext> {
    const context = await browser.newContext({
      viewport,
      userAgent: undefined, // Use Chrome's default UA
      locale: 'en-US',
      timezoneId: 'America/New_York',
    });

    await context.addCookies(cookies);
    return context;
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd services/data-collector && pnpm test -- tests/session.test.ts`

Expected: All 7 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add services/data-collector/src/browser/session.ts services/data-collector/tests/session.test.ts
git commit -m "feat(data-collector): add browser session manager with cookie injection"
```

---

## Task 8: Response Interceptor

**Files:**
- Create: `services/data-collector/src/browser/interceptor.ts`
- Create: `services/data-collector/tests/interceptor.test.ts`

Intercepts Playwright responses matching X's GraphQL endpoint patterns.

- [ ] **Step 1: Write the failing test**

Create `services/data-collector/tests/interceptor.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import {
  matchEndpoint,
  type EndpointMatch,
} from '../src/browser/interceptor.js';

describe('matchEndpoint', () => {
  it('matches SearchTimeline URLs', () => {
    const url =
      'https://x.com/i/api/graphql/abc123xyz/SearchTimeline?variables=%7B%22rawQuery%22%3A%22test%22%7D';
    const match = matchEndpoint(url);
    expect(match).not.toBeNull();
    expect(match!.endpoint).toBe('SearchTimeline');
  });

  it('matches UserTweets URLs', () => {
    const url =
      'https://x.com/i/api/graphql/def456/UserTweets?variables=%7B%7D';
    const match = matchEndpoint(url);
    expect(match).not.toBeNull();
    expect(match!.endpoint).toBe('UserTweets');
  });

  it('matches UserTweetsAndReplies URLs', () => {
    const url =
      'https://x.com/i/api/graphql/ghi789/UserTweetsAndReplies?variables=%7B%7D';
    const match = matchEndpoint(url);
    expect(match).not.toBeNull();
    expect(match!.endpoint).toBe('UserTweetsAndReplies');
  });

  it('matches HomeTimeline URLs', () => {
    const url = 'https://x.com/i/api/graphql/jkl012/HomeTimeline?variables=%7B%7D';
    const match = matchEndpoint(url);
    expect(match).not.toBeNull();
    expect(match!.endpoint).toBe('HomeTimeline');
  });

  it('matches HomeLatestTimeline URLs', () => {
    const url =
      'https://x.com/i/api/graphql/mno345/HomeLatestTimeline?variables=%7B%7D';
    const match = matchEndpoint(url);
    expect(match).not.toBeNull();
    expect(match!.endpoint).toBe('HomeLatestTimeline');
  });

  it('matches TweetDetail URLs', () => {
    const url =
      'https://x.com/i/api/graphql/pqr678/TweetDetail?variables=%7B%7D';
    const match = matchEndpoint(url);
    expect(match).not.toBeNull();
    expect(match!.endpoint).toBe('TweetDetail');
  });

  it('returns null for non-matching URLs', () => {
    expect(matchEndpoint('https://x.com/home')).toBeNull();
    expect(matchEndpoint('https://x.com/i/api/graphql/abc/Unknown')).toBeNull();
    expect(matchEndpoint('https://google.com')).toBeNull();
  });

  it('handles twitter.com domain', () => {
    const url =
      'https://twitter.com/i/api/graphql/abc/SearchTimeline?variables=%7B%7D';
    const match = matchEndpoint(url);
    expect(match).not.toBeNull();
    expect(match!.endpoint).toBe('SearchTimeline');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd services/data-collector && pnpm test -- tests/interceptor.test.ts`

Expected: FAIL — module not found.

- [ ] **Step 3: Write the implementation**

Create `services/data-collector/src/browser/interceptor.ts`:

```typescript
import type { Page, Response as PlaywrightResponse } from 'playwright';
import type { GraphQLEndpoint } from '../parser/tweet.parser.js';

const ENDPOINT_NAMES: GraphQLEndpoint[] = [
  'SearchTimeline',
  'UserTweets',
  'UserTweetsAndReplies',
  'HomeTimeline',
  'HomeLatestTimeline',
  'TweetDetail',
];

const GRAPHQL_PATH_RE =
  /^https:\/\/(?:x|twitter)\.com\/i\/api\/graphql\/[^/]+\/(\w+)/;

export interface EndpointMatch {
  endpoint: GraphQLEndpoint;
  url: string;
}

/** Check if a URL matches one of X's known GraphQL endpoints. */
export function matchEndpoint(url: string): EndpointMatch | null {
  const m = GRAPHQL_PATH_RE.exec(url);
  if (!m) return null;

  const name = m[1];
  if (!ENDPOINT_NAMES.includes(name as GraphQLEndpoint)) return null;

  return { endpoint: name as GraphQLEndpoint, url };
}

export type TweetHandler = (
  responseJson: unknown,
  endpoint: GraphQLEndpoint,
) => void;

/**
 * Attach a response interceptor to a Playwright page.
 * Calls handler whenever a matching GraphQL response is received.
 */
export function attachInterceptor(
  page: Page,
  handler: TweetHandler,
): void {
  page.on('response', async (response: PlaywrightResponse) => {
    const url = response.url();
    const match = matchEndpoint(url);
    if (!match) return;

    // Only process successful JSON responses
    if (response.status() !== 200) return;

    try {
      const json = await response.json();
      handler(json, match.endpoint);
    } catch {
      // Response body not available or not JSON — skip
    }
  });
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd services/data-collector && pnpm test -- tests/interceptor.test.ts`

Expected: All 8 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add services/data-collector/src/browser/interceptor.ts services/data-collector/tests/interceptor.test.ts
git commit -m "feat(data-collector): add GraphQL response interceptor"
```

---

## Task 9: Strategy Interface + Search Strategy

**Files:**
- Create: `services/data-collector/src/strategies/strategy.ts`
- Create: `services/data-collector/src/strategies/search.strategy.ts`
- Create: `services/data-collector/tests/search.strategy.test.ts`

- [ ] **Step 1: Write the strategy interface**

Create `services/data-collector/src/strategies/strategy.ts`:

```typescript
import type { Page } from 'playwright';

export interface StrategyContext {
  /** Random delay in ms between min and max. */
  randomDelay(minMs: number, maxMs: number): Promise<void>;
  /** Report how many tweets were collected. */
  onTweetsCollected(count: number): void;
}

export interface Strategy {
  readonly name: string;
  execute(page: Page, ctx: StrategyContext): Promise<void>;
}

/** Sleep for a random duration between min and max ms. */
export function randomDelay(minMs: number, maxMs: number): Promise<void> {
  const ms = minMs + Math.floor(Math.random() * (maxMs - minMs + 1));
  return new Promise((r) => setTimeout(r, ms));
}
```

- [ ] **Step 2: Write the failing test for SearchStrategy**

Create `services/data-collector/tests/search.strategy.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { SearchStrategy } from '../src/strategies/search.strategy.js';
import type { SearchStrategyConfig } from '../src/config/config.js';
import type { TimingConfig } from '../src/config/config.js';

describe('SearchStrategy', () => {
  const config: SearchStrategyConfig = {
    enabled: true,
    queries: ['#test', '#disinfo'],
    mode: 'live',
    maxScrolls: 5,
  };

  const timing: TimingConfig = {
    scrollDelayMs: [100, 200],
    navigationDelayMs: [100, 200],
    profileRotationMin: 30,
    sessionMaxMin: 120,
    cooldownMin: 10,
    idleTimeoutMs: 1000,
  };

  it('has correct name', () => {
    const strategy = new SearchStrategy(config, timing);
    expect(strategy.name).toBe('search');
  });

  it('builds correct search URLs', () => {
    const strategy = new SearchStrategy(config, timing);
    const urls = strategy.buildSearchUrls();

    expect(urls).toHaveLength(2);
    expect(urls[0]).toBe(
      'https://x.com/search?q=%23test&src=typed_query&f=live',
    );
    expect(urls[1]).toBe(
      'https://x.com/search?q=%23disinfo&src=typed_query&f=live',
    );
  });

  it('uses top mode when configured', () => {
    const topConfig = { ...config, mode: 'top' as const };
    const strategy = new SearchStrategy(topConfig, timing);
    const urls = strategy.buildSearchUrls();

    expect(urls[0]).toBe(
      'https://x.com/search?q=%23test&src=typed_query&f=top',
    );
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `cd services/data-collector && pnpm test -- tests/search.strategy.test.ts`

Expected: FAIL — module not found.

- [ ] **Step 4: Write the SearchStrategy implementation**

Create `services/data-collector/src/strategies/search.strategy.ts`:

```typescript
import type { Page } from 'playwright';
import type { Strategy, StrategyContext } from './strategy.js';
import type { SearchStrategyConfig, TimingConfig } from '../config/config.js';
import { randomDelay } from './strategy.js';

export class SearchStrategy implements Strategy {
  readonly name = 'search';

  constructor(
    private readonly config: SearchStrategyConfig,
    private readonly timing: TimingConfig,
  ) {}

  /** Build the full search URLs for all configured queries. */
  buildSearchUrls(): string[] {
    const mode = this.config.mode === 'top' ? 'top' : 'live';
    return this.config.queries.map((query) => {
      const encoded = encodeURIComponent(query);
      return `https://x.com/search?q=${encoded}&src=typed_query&f=${mode}`;
    });
  }

  async execute(page: Page, ctx: StrategyContext): Promise<void> {
    const urls = this.buildSearchUrls();

    for (const url of urls) {
      await page.goto(url, { waitUntil: 'networkidle' });

      // Wait for initial content to load
      await page.waitForTimeout(2000);

      let scrollCount = 0;
      let lastTweetCount = 0;
      let idleScrolls = 0;

      while (scrollCount < this.config.maxScrolls) {
        await page.evaluate(() => {
          window.scrollBy(0, window.innerHeight);
        });

        await randomDelay(
          this.timing.scrollDelayMs[0],
          this.timing.scrollDelayMs[1],
        );

        scrollCount++;

        // Check if we got new content by looking at tweet count
        const currentCount = await page
          .locator('article[data-testid="tweet"]')
          .count()
          .catch(() => 0);

        if (currentCount === lastTweetCount) {
          idleScrolls++;
          if (idleScrolls >= 3) break; // No new content after 3 scrolls
        } else {
          idleScrolls = 0;
        }
        lastTweetCount = currentCount;
      }

      // Delay between search queries
      await randomDelay(
        this.timing.navigationDelayMs[0],
        this.timing.navigationDelayMs[1],
      );
    }
  }
}
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `cd services/data-collector && pnpm test -- tests/search.strategy.test.ts`

Expected: All 3 tests PASS.

- [ ] **Step 6: Commit**

```bash
git add services/data-collector/src/strategies/ services/data-collector/tests/search.strategy.test.ts
git commit -m "feat(data-collector): add strategy interface and search strategy"
```

---

## Task 10: Timeline, Feed, and Thread Strategies

**Files:**
- Create: `services/data-collector/src/strategies/timeline.strategy.ts`
- Create: `services/data-collector/src/strategies/feed.strategy.ts`
- Create: `services/data-collector/src/strategies/thread.strategy.ts`

These follow the same pattern as SearchStrategy.

- [ ] **Step 1: Write TimelineStrategy**

Create `services/data-collector/src/strategies/timeline.strategy.ts`:

```typescript
import type { Page } from 'playwright';
import type { Strategy, StrategyContext } from './strategy.js';
import type { UserTimelineStrategyConfig, TimingConfig } from '../config/config.js';
import { randomDelay } from './strategy.js';

export class TimelineStrategy implements Strategy {
  readonly name = 'userTimeline';

  constructor(
    private readonly config: UserTimelineStrategyConfig,
    private readonly timing: TimingConfig,
  ) {}

  /** Build URLs for each configured handle. */
  buildTimelineUrls(): string[] {
    return this.config.handles.map((handle) => {
      const suffix = this.config.includeReplies ? '/with_replies' : '';
      return `https://x.com/${handle}${suffix}`;
    });
  }

  async execute(page: Page, ctx: StrategyContext): Promise<void> {
    const urls = this.buildTimelineUrls();

    for (const url of urls) {
      await page.goto(url, { waitUntil: 'networkidle' });
      await page.waitForTimeout(2000);

      let scrollCount = 0;
      let lastTweetCount = 0;
      let idleScrolls = 0;

      while (scrollCount < this.config.maxScrolls) {
        await page.evaluate(() => window.scrollBy(0, window.innerHeight));
        await randomDelay(this.timing.scrollDelayMs[0], this.timing.scrollDelayMs[1]);

        scrollCount++;
        const currentCount = await page
          .locator('article[data-testid="tweet"]')
          .count()
          .catch(() => 0);

        if (currentCount === lastTweetCount) {
          idleScrolls++;
          if (idleScrolls >= 3) break;
        } else {
          idleScrolls = 0;
        }
        lastTweetCount = currentCount;
      }

      await randomDelay(this.timing.navigationDelayMs[0], this.timing.navigationDelayMs[1]);
    }
  }
}
```

- [ ] **Step 2: Write FeedStrategy**

Create `services/data-collector/src/strategies/feed.strategy.ts`:

```typescript
import type { Page } from 'playwright';
import type { Strategy, StrategyContext } from './strategy.js';
import type { HomeFeedStrategyConfig, TimingConfig } from '../config/config.js';
import { randomDelay } from './strategy.js';

export class FeedStrategy implements Strategy {
  readonly name = 'homeFeed';

  constructor(
    private readonly config: HomeFeedStrategyConfig,
    private readonly timing: TimingConfig,
  ) {}

  async execute(page: Page, ctx: StrategyContext): Promise<void> {
    await page.goto('https://x.com/home', { waitUntil: 'networkidle' });
    await page.waitForTimeout(2000);

    // Switch to "Latest" tab if configured
    if (this.config.feed === 'latest') {
      try {
        // Click the sparkle icon / "Latest" tab to switch from "For You"
        const latestTab = page.locator('a[href="/home"][role="tab"]').last();
        if (await latestTab.isVisible()) {
          await latestTab.click();
          await page.waitForTimeout(1500);
        }
      } catch {
        // Tab might not be visible or already on latest — continue
      }
    }

    let scrollCount = 0;
    let lastTweetCount = 0;
    let idleScrolls = 0;

    while (scrollCount < this.config.maxScrolls) {
      await page.evaluate(() => window.scrollBy(0, window.innerHeight));
      await randomDelay(this.timing.scrollDelayMs[0], this.timing.scrollDelayMs[1]);

      scrollCount++;
      const currentCount = await page
        .locator('article[data-testid="tweet"]')
        .count()
        .catch(() => 0);

      if (currentCount === lastTweetCount) {
        idleScrolls++;
        if (idleScrolls >= 3) break;
      } else {
        idleScrolls = 0;
      }
      lastTweetCount = currentCount;
    }
  }
}
```

- [ ] **Step 3: Write ThreadStrategy**

Create `services/data-collector/src/strategies/thread.strategy.ts`:

```typescript
import type { Page } from 'playwright';
import type { Strategy, StrategyContext } from './strategy.js';
import type { ThreadExpansionStrategyConfig, TimingConfig } from '../config/config.js';
import { randomDelay } from './strategy.js';

export class ThreadStrategy implements Strategy {
  readonly name = 'threadExpansion';
  private readonly pendingUrls: string[] = [];

  constructor(
    private readonly config: ThreadExpansionStrategyConfig,
    private readonly timing: TimingConfig,
  ) {}

  /** Queue a thread URL for expansion. */
  enqueue(url: string): void {
    if (this.pendingUrls.length < 1000) {
      this.pendingUrls.push(url);
    }
  }

  /** Number of pending thread URLs. */
  get pendingCount(): number {
    return this.pendingUrls.length;
  }

  async execute(page: Page, ctx: StrategyContext): Promise<void> {
    let expanded = 0;

    while (this.pendingUrls.length > 0 && expanded < this.config.maxDepth) {
      const url = this.pendingUrls.shift()!;

      await page.goto(url, { waitUntil: 'networkidle' });
      await page.waitForTimeout(2000);

      // Scroll through the conversation to load replies
      let scrollCount = 0;
      let idleScrolls = 0;
      let lastCount = 0;

      while (scrollCount < 10) {
        await page.evaluate(() => window.scrollBy(0, window.innerHeight));
        await randomDelay(this.timing.scrollDelayMs[0], this.timing.scrollDelayMs[1]);

        scrollCount++;
        const currentCount = await page
          .locator('article[data-testid="tweet"]')
          .count()
          .catch(() => 0);

        if (currentCount === lastCount) {
          idleScrolls++;
          if (idleScrolls >= 2) break;
        } else {
          idleScrolls = 0;
        }
        lastCount = currentCount;
      }

      expanded++;
      await randomDelay(this.timing.navigationDelayMs[0], this.timing.navigationDelayMs[1]);
    }
  }
}
```

- [ ] **Step 4: Verify all existing tests still pass**

Run: `cd services/data-collector && pnpm test`

Expected: All tests PASS.

- [ ] **Step 5: Commit**

```bash
git add services/data-collector/src/strategies/
git commit -m "feat(data-collector): add timeline, feed, and thread strategies"
```

---

## Task 11: Collector Orchestrator

**Files:**
- Create: `services/data-collector/src/collector.ts`
- Create: `services/data-collector/tests/collector.test.ts`

The orchestrator ties everything together: manages browser sessions, rotates profiles, runs strategies, deduplicates, and uploads.

- [ ] **Step 1: Write the failing test**

Create `services/data-collector/tests/collector.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { Deduplicator } from '../src/collector.js';

describe('Deduplicator', () => {
  it('returns true for new IDs', () => {
    const dedup = new Deduplicator();
    expect(dedup.isNew('abc123')).toBe(true);
  });

  it('returns false for already-seen IDs', () => {
    const dedup = new Deduplicator();
    dedup.isNew('abc123');
    expect(dedup.isNew('abc123')).toBe(false);
  });

  it('tracks count of seen items', () => {
    const dedup = new Deduplicator();
    dedup.isNew('a');
    dedup.isNew('b');
    dedup.isNew('a'); // duplicate
    expect(dedup.size).toBe(2);
  });

  it('can be cleared', () => {
    const dedup = new Deduplicator();
    dedup.isNew('a');
    dedup.clear();
    expect(dedup.size).toBe(0);
    expect(dedup.isNew('a')).toBe(true); // Seen again after clear
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd services/data-collector && pnpm test -- tests/collector.test.ts`

Expected: FAIL — module not found.

- [ ] **Step 3: Write the implementation**

Create `services/data-collector/src/collector.ts`:

```typescript
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';
import { SessionManager, type SessionProfile } from './browser/session.js';
import { attachInterceptor } from './browser/interceptor.js';
import { parseTweetsFromResponse, type RawTweet, type GraphQLEndpoint } from './parser/tweet.parser.js';
import { mapTweetToObservation } from './pipeline/mapper.js';
import { generateHmacKey, importHmacKey } from './pipeline/pseudonymizer.js';
import { Uploader } from './pipeline/uploader.js';
import { SearchStrategy } from './strategies/search.strategy.js';
import { TimelineStrategy } from './strategies/timeline.strategy.js';
import { FeedStrategy } from './strategies/feed.strategy.js';
import { ThreadStrategy } from './strategies/thread.strategy.js';
import type { Strategy } from './strategies/strategy.js';
import type { CollectorConfig } from './config/config.js';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';

export class Deduplicator {
  private readonly seen = new Set<string>();

  /** Returns true if the ID is new (not seen before). Adds it to the set. */
  isNew(id: string): boolean {
    if (this.seen.has(id)) return false;
    this.seen.add(id);
    return true;
  }

  get size(): number {
    return this.seen.size;
  }

  clear(): void {
    this.seen.clear();
  }
}

export interface CollectorStats {
  tweetsCollected: number;
  tweetsUploaded: number;
  duplicatesSkipped: number;
  batchesSent: number;
  errors: number;
}

export class Collector {
  private readonly config: CollectorConfig;
  private readonly sessionManager = new SessionManager();
  private readonly dedup = new Deduplicator();
  private readonly uploader: Uploader;
  private readonly stats: CollectorStats = {
    tweetsCollected: 0,
    tweetsUploaded: 0,
    duplicatesSkipped: 0,
    batchesSent: 0,
    errors: 0,
  };

  private hmacKey!: Buffer;
  private browser: Browser | null = null;
  private profiles: SessionProfile[] = [];
  private currentProfileIndex = -1;
  private pendingTweets: RawTweet[] = [];
  private threadStrategy: ThreadStrategy | null = null;

  constructor(config: CollectorConfig) {
    this.config = config;
    this.uploader = new Uploader({
      baseUrl: config.api.baseUrl,
      collectorHash: config.api.collectorHash,
      tier: config.api.tier,
      batchSize: 10,
    });
  }

  /** Initialize HMAC key — load from file or generate new. */
  private initHmacKey(dataDir: string): void {
    const keyPath = join(dataDir, 'hmac-key.bin');

    if (existsSync(keyPath)) {
      const bytes = readFileSync(keyPath);
      this.hmacKey = importHmacKey(Buffer.from(bytes));
      console.log('[collector] Loaded existing HMAC key');
    } else {
      this.hmacKey = generateHmacKey();
      mkdirSync(dirname(keyPath), { recursive: true });
      writeFileSync(keyPath, this.hmacKey);
      console.log('[collector] Generated new HMAC key');
    }
  }

  /** Build the list of enabled strategies. */
  private buildStrategies(): Strategy[] {
    const strategies: Strategy[] = [];
    const { strategies: s, timing } = this.config;

    if (s.search.enabled) {
      strategies.push(new SearchStrategy(s.search, timing));
    }
    if (s.userTimeline.enabled) {
      strategies.push(new TimelineStrategy(s.userTimeline, timing));
    }
    if (s.homeFeed.enabled) {
      strategies.push(new FeedStrategy(s.homeFeed, timing));
    }
    if (s.threadExpansion.enabled) {
      this.threadStrategy = new ThreadStrategy(s.threadExpansion, timing);
      strategies.push(this.threadStrategy);
    }

    return strategies;
  }

  /** Handle intercepted GraphQL response — parse, deduplicate, buffer. */
  private handleResponse(responseJson: unknown, endpoint: GraphQLEndpoint): void {
    const tweets = parseTweetsFromResponse(responseJson, endpoint);

    for (const tweet of tweets) {
      this.stats.tweetsCollected++;

      // Deduplicate by rest_id (pre-hash)
      if (!this.dedup.isNew(tweet.restId)) {
        this.stats.duplicatesSkipped++;
        continue;
      }

      this.pendingTweets.push(tweet);

      // Queue thread expansion for reply chains
      if (
        this.threadStrategy &&
        tweet.conversationId &&
        tweet.conversationId !== tweet.restId
      ) {
        this.threadStrategy.enqueue(
          `https://x.com/i/status/${tweet.conversationId}`,
        );
      }
    }
  }

  /** Flush pending tweets — map, pseudonymize, upload. */
  private async flushPending(): Promise<void> {
    if (this.pendingTweets.length === 0) return;

    const observations = this.pendingTweets.map((tweet) =>
      mapTweetToObservation(tweet, this.hmacKey, this.config.api.tier),
    );

    this.pendingTweets = [];

    try {
      await this.uploader.upload(observations);
      this.stats.tweetsUploaded += observations.length;
      this.stats.batchesSent++;
      console.log(
        `[collector] Uploaded ${observations.length} observations (total: ${this.stats.tweetsUploaded})`,
      );
    } catch (err) {
      this.stats.errors++;
      console.error('[collector] Upload failed:', err);
    }
  }

  /** Run a single collection pass through the given strategies. */
  async collect(
    strategyFilter?: string[],
    dataDir = 'data',
  ): Promise<CollectorStats> {
    this.initHmacKey(dataDir);

    // Initialize profiles
    this.profiles = this.config.profiles.map((p) => ({
      name: p.name,
      cookies: p.cookies,
      stale: false,
    }));

    const allStrategies = this.buildStrategies();
    const strategies = strategyFilter
      ? allStrategies.filter((s) => strategyFilter.includes(s.name))
      : allStrategies;

    if (strategies.length === 0) {
      console.log('[collector] No strategies enabled or matched filter');
      return this.stats;
    }

    // Pick first available profile
    this.currentProfileIndex = this.sessionManager.nextProfile(
      this.profiles,
      -1,
    );
    if (this.currentProfileIndex === -1) {
      console.error('[collector] All profiles are stale');
      return this.stats;
    }

    // Launch browser
    this.browser = await chromium.launch({
      headless: true,
      channel: 'chrome',
    });

    try {
      const profile = this.profiles[this.currentProfileIndex];
      const cookies = this.sessionManager.loadCookies(profile.cookies);
      const viewport = this.sessionManager.randomViewport(1280, 1920);
      const context = await this.sessionManager.createContext(
        this.browser,
        cookies,
        viewport,
      );

      const page = await context.newPage();

      // Attach response interceptor
      attachInterceptor(page, (json, endpoint) =>
        this.handleResponse(json, endpoint),
      );

      // Run each strategy
      for (const strategy of strategies) {
        console.log(`[collector] Running strategy: ${strategy.name}`);

        const ctx = {
          randomDelay: async (min: number, max: number) => {
            const ms = min + Math.floor(Math.random() * (max - min));
            await new Promise((r) => setTimeout(r, ms));
          },
          onTweetsCollected: (count: number) => {
            console.log(
              `[collector] ${strategy.name}: ${count} tweets in view`,
            );
          },
        };

        try {
          await strategy.execute(page, ctx);
        } catch (err) {
          console.error(
            `[collector] Strategy ${strategy.name} failed:`,
            err,
          );
          this.stats.errors++;
        }

        // Flush after each strategy
        await this.flushPending();
      }

      await context.close();
    } finally {
      await this.browser.close();
      this.browser = null;
    }

    // Final flush
    await this.flushPending();

    console.log(
      `[collector] Done. Collected: ${this.stats.tweetsCollected}, Uploaded: ${this.stats.tweetsUploaded}, Dupes: ${this.stats.duplicatesSkipped}, Errors: ${this.stats.errors}`,
    );

    return this.stats;
  }

  /** Run continuously, rotating profiles and strategies. */
  async daemon(dataDir = 'data'): Promise<never> {
    console.log('[collector] Starting daemon mode');

    while (true) {
      try {
        await this.collect(undefined, dataDir);
      } catch (err) {
        console.error('[collector] Daemon cycle failed:', err);
        this.stats.errors++;
      }

      // Write health status
      const healthPath = join(dataDir, this.config.daemon.healthFile);
      const health = {
        lastRun: new Date().toISOString(),
        stats: { ...this.stats },
        profiles: this.profiles.map((p) => ({
          name: p.name,
          stale: p.stale,
        })),
      };

      try {
        mkdirSync(dirname(healthPath), { recursive: true });
        writeFileSync(healthPath, JSON.stringify(health, null, 2));
      } catch {
        // Non-critical
      }

      // Cooldown between cycles
      const cooldownMs = this.config.timing.cooldownMin * 60_000;
      console.log(
        `[collector] Cooldown: ${this.config.timing.cooldownMin} minutes`,
      );
      await new Promise((r) => setTimeout(r, cooldownMs));
    }
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd services/data-collector && pnpm test -- tests/collector.test.ts`

Expected: All 4 tests PASS.

- [ ] **Step 5: Run full test suite**

Run: `cd services/data-collector && pnpm test`

Expected: All tests across all files PASS.

- [ ] **Step 6: Commit**

```bash
git add services/data-collector/src/collector.ts services/data-collector/tests/collector.test.ts
git commit -m "feat(data-collector): add collector orchestrator with dedup and health"
```

---

## Task 12: CLI Entry Point

**Files:**
- Create: `services/data-collector/src/main.ts`

- [ ] **Step 1: Write the CLI entry point**

Create `services/data-collector/src/main.ts`:

```typescript
import { Command } from 'commander';
import { loadConfig } from './config/config.js';
import { Collector } from './collector.js';

const program = new Command();

program
  .name('data-collector')
  .description('Playwright-based X/Twitter data collector for Dissipate')
  .version('0.1.0');

program
  .command('collect')
  .description('Run a single collection pass and exit')
  .option(
    '-s, --strategies <strategies>',
    'Comma-separated strategy names to run (search,userTimeline,homeFeed,threadExpansion)',
  )
  .option(
    '-c, --config <path>',
    'Path to config.yaml',
    'config.yaml',
  )
  .option('-d, --data-dir <path>', 'Path to data directory', 'data')
  .action(async (opts) => {
    const config = loadConfig(opts.config);
    const collector = new Collector(config);
    const filter = opts.strategies
      ? opts.strategies.split(',').map((s: string) => s.trim())
      : undefined;

    const stats = await collector.collect(filter, opts.dataDir);
    console.log('[main] Collection complete:', stats);
    process.exit(0);
  });

program
  .command('daemon')
  .description('Run continuously, rotating through strategies')
  .option(
    '-c, --config <path>',
    'Path to config.yaml',
    'config.yaml',
  )
  .option('-d, --data-dir <path>', 'Path to data directory', 'data')
  .action(async (opts) => {
    const config = loadConfig(opts.config);
    const collector = new Collector(config);
    await collector.daemon(opts.dataDir);
  });

program.parse();
```

- [ ] **Step 2: Verify the CLI parses help correctly**

Run: `cd services/data-collector && pnpm dev -- --help`

Expected output showing `collect` and `daemon` commands.

- [ ] **Step 3: Commit**

```bash
git add services/data-collector/src/main.ts
git commit -m "feat(data-collector): add CLI entry point with collect and daemon commands"
```

---

## Task 13: Dockerfile and Docker Compose

**Files:**
- Create: `services/data-collector/Dockerfile`
- Modify: `docker-compose.dev.yml`

- [ ] **Step 1: Write the Dockerfile**

Create `services/data-collector/Dockerfile`:

```dockerfile
FROM node:22-slim

# Install Playwright system dependencies
RUN npx playwright install-deps chromium

WORKDIR /app

# Copy package files
COPY services/data-collector/package.json services/data-collector/pnpm-lock.yaml* ./

# Install pnpm and dependencies
RUN corepack enable && corepack prepare pnpm@latest --activate
RUN pnpm install --frozen-lockfile || pnpm install

# Install Playwright browsers
RUN npx playwright install chromium

# Copy source
COPY services/data-collector/src ./src
COPY services/data-collector/tsconfig.json ./

# Build
RUN pnpm build

# Default to daemon mode
CMD ["node", "dist/main.js", "daemon"]
```

- [ ] **Step 2: Add to docker-compose.dev.yml**

Add the following service block to `docker-compose.dev.yml` alongside the existing services:

```yaml
  data-collector:
    build:
      context: .
      dockerfile: services/data-collector/Dockerfile
    container_name: dissipate-data-collector
    restart: on-failure
    volumes:
      - ./services/data-collector/data:/app/data
      - ./services/data-collector/config.yaml:/app/config.yaml:ro
    environment:
      - API_BASE_URL=http://api:3000
    depends_on:
      api:
        condition: service_started
    networks:
      - dissipate-dev
    profiles:
      - collector
```

Note the `profiles: [collector]` — this means the service won't start with a regular `docker compose up` unless you explicitly include it: `docker compose --profile collector up data-collector`.

- [ ] **Step 3: Verify Docker build**

Run: `docker build -f services/data-collector/Dockerfile -t dissipate-data-collector .` (from project root)

Expected: Build succeeds.

- [ ] **Step 4: Commit**

```bash
git add services/data-collector/Dockerfile docker-compose.dev.yml
git commit -m "feat(data-collector): add Dockerfile and docker-compose integration"
```

---

## Task 14: Integration Smoke Test

**Files:**
- Create: `services/data-collector/tests/integration/smoke.test.ts`

End-to-end test that verifies the full pipeline works with a mocked API.

- [ ] **Step 1: Write the integration test**

Create `services/data-collector/tests/integration/smoke.test.ts`:

```typescript
import { describe, it, expect, vi } from 'vitest';
import { parseTweetsFromResponse } from '../../src/parser/tweet.parser.js';
import { mapTweetToObservation } from '../../src/pipeline/mapper.js';
import { generateHmacKey } from '../../src/pipeline/pseudonymizer.js';
import { Uploader } from '../../src/pipeline/uploader.js';
import { Deduplicator } from '../../src/collector.js';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('integration: full pipeline smoke test', () => {
  it('parses fixture then maps then pseudonymizes then uploads', async () => {
    // 1. Parse GraphQL response
    const fixture = JSON.parse(
      readFileSync(
        join(__dirname, '../fixtures/search-timeline.json'),
        'utf-8',
      ),
    );
    const tweets = parseTweetsFromResponse(fixture, 'SearchTimeline');
    expect(tweets.length).toBeGreaterThan(0);

    // 2. Deduplicate
    const dedup = new Deduplicator();
    const newTweets = tweets.filter((t) => dedup.isNew(t.restId));
    expect(newTweets.length).toBe(tweets.length); // All new on first pass

    // Re-processing should yield 0 new
    const secondPass = tweets.filter((t) => dedup.isNew(t.restId));
    expect(secondPass.length).toBe(0);

    // 3. Map to observations with pseudonymization
    const hmacKey = generateHmacKey();
    const observations = newTweets.map((t) =>
      mapTweetToObservation(t, hmacKey, 3),
    );

    // Verify pseudonymization
    for (const obs of observations) {
      expect(obs.platform).toBe('x_twitter');
      expect(obs.platform_post_id).toHaveLength(64);
      expect(obs.platform_post_id).toMatch(/^[0-9a-f]{64}$/);
      expect(obs.platform_author_id).toHaveLength(64);
      expect(obs.dp_epsilon).toBe(0.5);
      expect(obs.text_hash).toHaveLength(64);
      expect(obs.observed_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    }

    // Verify text_excerpt present for tier 3
    const withText = observations.filter((o) => o.text_excerpt);
    expect(withText.length).toBe(observations.length);

    // 4. Upload (mocked)
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 202,
      json: () =>
        Promise.resolve({
          accepted: observations.length,
          rejected: 0,
          duplicates: 0,
          total: observations.length,
        }),
    });

    const uploader = new Uploader({
      baseUrl: 'http://localhost:3000',
      collectorHash: 'a'.repeat(64),
      tier: 3,
      batchSize: 10,
      fetchFn: mockFetch,
    });

    await uploader.upload(observations);

    expect(mockFetch).toHaveBeenCalled();
    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe('http://localhost:3000/v1/observations/batch');

    const body = JSON.parse(init.body);
    expect(body.observations.length).toBe(observations.length);
    expect(body.tier).toBe(3);
    expect(body.extension_version).toBe('data-collector/0.1.0');
  });
});
```

- [ ] **Step 2: Run the integration test**

Run: `cd services/data-collector && pnpm test -- tests/integration/smoke.test.ts`

Expected: PASS.

- [ ] **Step 3: Run full test suite one final time**

Run: `cd services/data-collector && pnpm test`

Expected: All tests PASS.

- [ ] **Step 4: Commit**

```bash
git add services/data-collector/tests/integration/
git commit -m "test(data-collector): add integration smoke test for full pipeline"
```
