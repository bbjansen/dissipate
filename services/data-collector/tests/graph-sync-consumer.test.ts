import { describe, it, expect, vi } from 'vitest';
import { GraphSyncJobHandler, type GraphSyncJob } from '../src/graph-sync-consumer.js';

describe('GraphSyncJobHandler', () => {
  it('validates valid job payload', () => {
    const valid: GraphSyncJob = {
      user_id: '550e8400-e29b-41d4-a716-446655440000',
      platform: 'x_twitter',
      handle: 'testhandle',
      tier: 2,
      priority: 1,
    };
    expect(GraphSyncJobHandler.validateJob(valid)).toBe(true);
  });

  it('rejects empty object', () => {
    expect(GraphSyncJobHandler.validateJob({})).toBe(false);
  });

  it('rejects null', () => {
    expect(GraphSyncJobHandler.validateJob(null)).toBe(false);
  });

  it('rejects job with missing user_id', () => {
    expect(
      GraphSyncJobHandler.validateJob({
        platform: 'x_twitter',
        handle: 'testhandle',
        tier: 2,
        priority: 1,
      }),
    ).toBe(false);
  });

  it('rejects job with missing handle', () => {
    expect(
      GraphSyncJobHandler.validateJob({
        user_id: '550e8400-e29b-41d4-a716-446655440000',
        platform: 'x_twitter',
        tier: 2,
        priority: 1,
      }),
    ).toBe(false);
  });

  it('rejects job with empty handle', () => {
    expect(
      GraphSyncJobHandler.validateJob({
        user_id: '550e8400-e29b-41d4-a716-446655440000',
        platform: 'x_twitter',
        handle: '',
        tier: 2,
        priority: 1,
      }),
    ).toBe(false);
  });

  it('computes maxScrolls for tier 2', () => {
    expect(GraphSyncJobHandler.maxScrollsForTier(2)).toBe(50);
  });

  it('computes maxScrolls for tier 3', () => {
    expect(GraphSyncJobHandler.maxScrollsForTier(3)).toBe(100);
  });

  it('computes maxScrolls for token purchase (tier > 3)', () => {
    expect(GraphSyncJobHandler.maxScrollsForTier(99)).toBe(200);
  });

  it('computes maxScrolls for tier 1 (should not normally happen)', () => {
    expect(GraphSyncJobHandler.maxScrollsForTier(1)).toBe(50);
  });
});
