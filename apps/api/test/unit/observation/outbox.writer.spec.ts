import { describe, expect, it, vi } from 'vitest';
import { OutboxWriter } from '../../../src/app/modules/observation/ingestion/writers/outbox.writer';
import type { OutboxRawPayload } from '../../../src/app/modules/observation/ingestion/writers/outbox.writer';

describe('OutboxWriter', () => {
  it('persists an outbox row with the right exchange + routing key', async () => {
    const tx = { query: vi.fn().mockResolvedValue(undefined) };
    const writer = new OutboxWriter();
    const payload: OutboxRawPayload = {
      event_id: 'evt-1',
      collector_id: 'col-1',
      tier: 'tier3',
      platform: 'x_twitter',
      observation: {
        platform_post_id: 'p1',
        platform_author_id: 'a1',
        platform: 'x_twitter',
        observed_at: 't',
        obs_type: 'post',
        dp_epsilon: 1,
      },
      received_at: 'r',
      extension_version: 'v',
      content_hash: 'h',
      is_duplicate: false,
      collector_trust_score: 0.5,
      trace_id: null,
    };

    await writer.write(tx as never, 'x_twitter', 3, payload);

    expect(tx.query).toHaveBeenCalledTimes(1);
    const params = tx.query.mock.calls[0]![1];
    expect(params[0]).toBe('ingest.raw');
    expect(params[1]).toBe('x_twitter.tier3');
    expect(JSON.parse(params[2]).event_id).toBe('evt-1');
  });
});
