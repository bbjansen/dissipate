import { describe, it, expect, beforeEach } from 'vitest';
import { ObservationValidator } from '../../src/app/modules/observation/validators/observation.validator';
import { ObservationItemDto } from '../../src/app/modules/observation/dto/request/observation-item.dto';

const HEX64 = 'a'.repeat(64);
const VALID: Partial<ObservationItemDto> = {
  platform: 'x_twitter' as any,
  platform_post_id: HEX64,
  platform_author_id: HEX64,
  observed_at: new Date().toISOString(),
  obs_type: 'post' as any,
  dp_epsilon: 1.0,
};

describe('ObservationValidator', () => {
  let validator: ObservationValidator;

  beforeEach(() => {
    validator = new ObservationValidator();
  });

  it('accepts a fully valid item', () => {
    const result = validator.validate(VALID as ObservationItemDto);
    expect(result.valid).toBe(true);
  });

  it('rejects when dp_epsilon is missing', () => {
    const { dp_epsilon, ...without } = VALID;
    void dp_epsilon;
    const result = validator.validate(without as ObservationItemDto);
    expect(result.valid).toBe(false);
    expect(result.rejection_code).toBe('DP_EPSILON_MISSING');
  });

  it('rejects when platform_post_id is not 64-char hex', () => {
    const result = validator.validate({
      ...VALID,
      platform_post_id: 'short',
    } as ObservationItemDto);
    expect(result.valid).toBe(false);
    expect(result.rejection_code).toBe('HMAC_FORMAT_INVALID');
  });

  it('rejects observed_at older than 30 days', () => {
    const old = new Date();
    old.setDate(old.getDate() - 31);
    const result = validator.validate({
      ...VALID,
      observed_at: old.toISOString(),
    } as ObservationItemDto);
    expect(result.valid).toBe(false);
    expect(result.rejection_code).toBe('OBSERVED_AT_OUT_OF_RANGE');
  });

  it('rejects observed_at more than 5 minutes in the future', () => {
    const future = new Date(Date.now() + 10 * 60 * 1000);
    const result = validator.validate({
      ...VALID,
      observed_at: future.toISOString(),
    } as ObservationItemDto);
    expect(result.valid).toBe(false);
    expect(result.rejection_code).toBe('OBSERVED_AT_OUT_OF_RANGE');
  });

  it('rejects platform_data larger than 4096 bytes', () => {
    const big = { x: 'y'.repeat(5000) };
    const result = validator.validate({ ...VALID, platform_data: big } as ObservationItemDto);
    expect(result.valid).toBe(false);
    expect(result.rejection_code).toBe('PAYLOAD_TOO_LARGE');
  });
});
