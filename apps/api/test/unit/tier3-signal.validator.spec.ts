import { describe, it, expect } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { Tier3SignalDto } from '../../src/app/modules/observation/dto/request/tier3-signal.dto';

const VALID_TIER3: Partial<Tier3SignalDto> = {
  platform: 'x_twitter' as any,
  window_start: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
  window_end: new Date().toISOString(),
  post_count: 50,
  author_count: 10,
  obs_type_distribution: { post: 0.8, reply: 0.2 } as any,
  top_hashtags: [],
  dp_epsilon: 1.0,
  extension_version: '1.0.0',
};

describe('Tier3SignalDto - minimum aggregate threshold', () => {
  it('accepts post_count = 50 (minimum threshold)', async () => {
    const dto = plainToInstance(Tier3SignalDto, VALID_TIER3);
    const errors = await validate(dto);
    expect(errors.filter((e) => e.property === 'post_count')).toHaveLength(0);
  });

  it('rejects post_count = 49 (below minimum aggregate threshold of 50)', async () => {
    const dto = plainToInstance(Tier3SignalDto, { ...VALID_TIER3, post_count: 49 });
    const errors = await validate(dto);
    expect(errors.some((e) => e.property === 'post_count')).toBe(true);
  });

  it('rejects author_count = 9 (below minimum of 10)', async () => {
    const dto = plainToInstance(Tier3SignalDto, { ...VALID_TIER3, author_count: 9 });
    const errors = await validate(dto);
    expect(errors.some((e) => e.property === 'author_count')).toBe(true);
  });

  it('rejects dp_epsilon = 0.05 (below 0.1 minimum)', async () => {
    const dto = plainToInstance(Tier3SignalDto, { ...VALID_TIER3, dp_epsilon: 0.05 });
    const errors = await validate(dto);
    expect(errors.some((e) => e.property === 'dp_epsilon')).toBe(true);
  });
});
