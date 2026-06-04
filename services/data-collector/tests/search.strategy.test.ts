import { describe, it, expect } from 'vitest';
import { SearchStrategy } from '../src/strategies/search.strategy.js';
import type { SearchStrategyConfig, TimingConfig } from '../src/config/config.js';

const timing: TimingConfig = {
  scrollDelayMs: [100, 200],
  navigationDelayMs: [100, 200],
  profileRotationMin: 30,
  sessionMaxMin: 120,
  cooldownMin: 10,
  idleTimeoutMs: 1000,
};

describe('SearchStrategy', () => {
  it('builds correct search URLs', () => {
    const config: SearchStrategyConfig = {
      enabled: true,
      queries: ['#test', '#disinfo'],
      mode: 'live',
      maxScrolls: 5,
    };
    const urls = new SearchStrategy(config, timing).buildSearchUrls();
    expect(urls).toHaveLength(2);
    expect(urls[0]).toContain('q=%23test');
    expect(urls[0]).toContain('f=live');
  });

  it('uses top mode', () => {
    const config: SearchStrategyConfig = {
      enabled: true,
      queries: ['#test'],
      mode: 'top',
      maxScrolls: 5,
    };
    expect(new SearchStrategy(config, timing).buildSearchUrls()[0]).toContain('f=top');
  });
});
