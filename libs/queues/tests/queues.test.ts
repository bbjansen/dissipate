import { describe, it, expect } from 'vitest';
import { Exchanges, Queues, RoutingKeys } from '../src/index.js';

describe('RabbitMQ constants', () => {
  it('all DLQ names follow .dlq suffix convention', () => {
    const dlqs = Object.entries(Queues)
      .filter(([k]) => k.startsWith('DLQ_'))
      .map(([, v]) => v as string);
    expect(dlqs.length).toBeGreaterThan(0);
    dlqs.forEach(name => expect(name).toMatch(/\.dlq$/));
  });

  it('routing key builder produces expected pattern', () => {
    const key = RoutingKeys.ingestPlatformTier('x_twitter', 'tier2');
    expect(key).toBe('x_twitter.tier2');
  });

  it('alert routing key builder produces expected pattern', () => {
    const key = RoutingKeys.alert('campaign', 'high');
    expect(key).toBe('alert.campaign.high');
  });
});
