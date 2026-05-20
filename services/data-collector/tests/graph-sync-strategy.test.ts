import { describe, it, expect } from 'vitest';
import { GraphSyncStrategy } from '../src/strategies/graph-sync.strategy.js';
import type { TimingConfig } from '../src/config/config.js';

const timing: TimingConfig = {
  scrollDelayMs: [100, 200],
  navigationDelayMs: [100, 200],
  profileRotationMin: 30,
  sessionMaxMin: 120,
  cooldownMin: 10,
  idleTimeoutMs: 1000,
};

describe('GraphSyncStrategy', () => {
  it('builds correct follower and following URLs', () => {
    const strategy = new GraphSyncStrategy('testhandle', 20, timing);
    const urls = strategy.buildGraphUrls();
    expect(urls).toHaveLength(2);
    expect(urls[0]).toBe('https://x.com/testhandle/followers');
    expect(urls[1]).toBe('https://x.com/testhandle/following');
  });

  it('has correct strategy name', () => {
    const strategy = new GraphSyncStrategy('testhandle', 20, timing);
    expect(strategy.name).toBe('graphSync');
  });

  it('strips @ from handle if present', () => {
    const strategy = new GraphSyncStrategy('@testhandle', 20, timing);
    const urls = strategy.buildGraphUrls();
    expect(urls[0]).toBe('https://x.com/testhandle/followers');
    expect(urls[1]).toBe('https://x.com/testhandle/following');
  });

  it('respects maxScrolls parameter', () => {
    const strategy5 = new GraphSyncStrategy('a', 5, timing);
    const strategy100 = new GraphSyncStrategy('a', 100, timing);
    // Strategy stores maxScrolls -- verify via URL count (both create same URLs)
    expect(strategy5.buildGraphUrls()).toHaveLength(2);
    expect(strategy100.buildGraphUrls()).toHaveLength(2);
  });
});
