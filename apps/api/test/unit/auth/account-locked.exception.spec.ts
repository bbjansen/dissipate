import { describe, expect, it } from 'vitest';
import { AccountLockedException } from '../../../src/app/modules/auth/account-locked.exception';

describe('AccountLockedException', () => {
  it('serialises to HTTP 423 with the retry-after seconds', () => {
    const ex = new AccountLockedException(120);
    expect(ex.getStatus()).toBe(423);
    const body = ex.getResponse() as Record<string, unknown>;
    expect(body.statusCode).toBe(423);
    expect(body.error).toBe('Locked');
    expect(body.retry_after_seconds).toBe(120);
    expect(body.message).toMatch(/too many failed/);
  });
});
