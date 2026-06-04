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
  search: { enabled: true, queries: ["#test"], mode: "live", maxScrolls: 10 }
  userTimeline: { enabled: false, handles: [], includeReplies: false, maxScrolls: 30 }
  homeFeed: { enabled: false, feed: "latest", maxScrolls: 40 }
  threadExpansion: { enabled: false, maxDepth: 10 }
timing: { scrollDelayMs: [2000, 5000], navigationDelayMs: [5000, 15000], profileRotationMin: 30, sessionMaxMin: 120, cooldownMin: 10, idleTimeoutMs: 10000 }
daemon: { healthFile: "data/health.json", backoffMin: 15, maxConsecutive429: 3 }
`);
    const config = loadConfig(path);
    expect(config.api.collectorHash).toHaveLength(64);
    expect(config.profiles[0].name).toBe('test');
    expect(config.strategies.search.queries).toEqual(['#test']);
  });

  it('throws on missing file', () => {
    expect(() => loadConfig('/nonexistent/config.yaml')).toThrow();
  });

  it('throws on invalid collectorHash', () => {
    const path = writeYaml(`
api: { baseUrl: "http://localhost:3000", collectorHash: "tooshort", tier: 3 }
profiles: [{ name: "t", cookies: "t.json" }]
strategies:
  search: { enabled: false, queries: [], mode: "live", maxScrolls: 50 }
  userTimeline: { enabled: false, handles: [], includeReplies: false, maxScrolls: 30 }
  homeFeed: { enabled: false, feed: "latest", maxScrolls: 40 }
  threadExpansion: { enabled: false, maxDepth: 10 }
timing: { scrollDelayMs: [2000, 5000], navigationDelayMs: [5000, 15000], profileRotationMin: 30, sessionMaxMin: 120, cooldownMin: 10, idleTimeoutMs: 10000 }
daemon: { healthFile: "data/health.json", backoffMin: 15, maxConsecutive429: 3 }
`);
    expect(() => loadConfig(path)).toThrow(/collectorHash/);
  });
});
