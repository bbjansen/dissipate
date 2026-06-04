import { describe, it, expect } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ObservationItemDto } from '../../../src/app/modules/observation/dto/request/observation-item.dto';

const VALID_HEX64 = 'a'.repeat(64);
const VALID_BASE: Partial<ObservationItemDto> = {
  platform: 'x_twitter' as any,
  platform_post_id: VALID_HEX64,
  platform_author_id: VALID_HEX64,
  observed_at: new Date().toISOString(),
  obs_type: 'post' as any,
  dp_epsilon: 1.0,
};

describe('Privacy Invariant: dp_epsilon required', () => {
  it('rejects when dp_epsilon is missing', async () => {
    const { dp_epsilon, ...without } = VALID_BASE;
    void dp_epsilon;
    const dto = plainToInstance(ObservationItemDto, without);
    const errors = await validate(dto);
    expect(errors.some((e) => e.property === 'dp_epsilon')).toBe(true);
  });

  it('rejects when dp_epsilon is 0', async () => {
    const dto = plainToInstance(ObservationItemDto, { ...VALID_BASE, dp_epsilon: 0 });
    const errors = await validate(dto);
    expect(errors.some((e) => e.property === 'dp_epsilon')).toBe(true);
  });

  it('rejects when dp_epsilon is 0.05 (below 0.1 minimum)', async () => {
    const dto = plainToInstance(ObservationItemDto, { ...VALID_BASE, dp_epsilon: 0.05 });
    const errors = await validate(dto);
    expect(errors.some((e) => e.property === 'dp_epsilon')).toBe(true);
  });

  it('accepts dp_epsilon = 0.1 (minimum valid)', async () => {
    const dto = plainToInstance(ObservationItemDto, { ...VALID_BASE, dp_epsilon: 0.1 });
    const errors = await validate(dto);
    expect(errors.filter((e) => e.property === 'dp_epsilon')).toHaveLength(0);
  });

  it('rejects platform_post_id with wrong length', async () => {
    const dto = plainToInstance(ObservationItemDto, { ...VALID_BASE, platform_post_id: 'abc' });
    const errors = await validate(dto);
    expect(errors.some((e) => e.property === 'platform_post_id')).toBe(true);
  });

  it('rejects platform_post_id with non-hex characters', async () => {
    const dto = plainToInstance(ObservationItemDto, {
      ...VALID_BASE,
      platform_post_id: 'Z'.repeat(64),
    });
    const errors = await validate(dto);
    expect(errors.some((e) => e.property === 'platform_post_id')).toBe(true);
  });
});
