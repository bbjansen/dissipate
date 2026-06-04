import { describe, expect, it, vi } from 'vitest';
import { GraphFetchResultProcessor } from '../../../src/app/modules/radar/graph-fetch-result.processor';

function build(overrides: { upsert?: any; flagged?: any[]; publish?: any } = {}) {
  const graphRepo = {
    upsertRelationships: vi.fn(overrides.upsert ?? (async () => 5)),
  };
  const graphQueries = {
    getFlaggedAccounts: vi.fn(async () => overrides.flagged ?? []),
  };
  const rmq = {
    publishToExchange: vi.fn(overrides.publish ?? (async () => undefined)),
  };
  return {
    processor: new GraphFetchResultProcessor(
      graphRepo as never,
      graphQueries as never,
      rmq as never
    ),
    graphRepo,
    graphQueries,
    rmq,
  };
}

describe('GraphFetchResultProcessor', () => {
  it('persists relationships, queries flagged, and skips alerts when none flagged', async () => {
    const { processor, graphRepo, graphQueries, rmq } = build();
    const result = await processor.persistAndAlert('u-1', [
      {
        target_author_id: 'a-1',
        target_screen_name: 's',
        relationship: 'follows',
        source: 'graph_sync',
      },
    ]);
    expect(graphRepo.upsertRelationships).toHaveBeenCalledOnce();
    expect(graphQueries.getFlaggedAccounts).toHaveBeenCalledWith('u-1');
    expect(rmq.publishToExchange).not.toHaveBeenCalled();
    expect(result.inserted).toBe(5);
  });

  it('publishes a capped (top-10) set of alerts for flagged accounts', async () => {
    const flagged = Array.from({ length: 15 }, (_, i) => ({
      target_author_id: `a-${i}`,
      screen_name: `s-${i}`,
      automation_score: 0.99,
      coordination_score: 0.5,
    }));
    const { processor, rmq } = build({ flagged });
    await processor.persistAndAlert('u-1', []);
    expect(rmq.publishToExchange).toHaveBeenCalledTimes(10);
  });

  it('classifies severity based on max score thresholds', async () => {
    const flagged = [
      { target_author_id: 'a-c', screen_name: 'c', automation_score: 0.98, coordination_score: 0 },
      { target_author_id: 'a-h', screen_name: 'h', automation_score: 0.85, coordination_score: 0 },
      { target_author_id: 'a-m', screen_name: 'm', automation_score: 0.75, coordination_score: 0 },
    ];
    const { processor, rmq } = build({ flagged });
    await processor.persistAndAlert('u-1', []);
    const calls = rmq.publishToExchange.mock.calls;
    expect(calls[0]![1]).toBe('alert.score.critical');
    expect(calls[1]![1]).toBe('alert.score.high');
    expect(calls[2]![1]).toBe('alert.score.medium');
  });
});
