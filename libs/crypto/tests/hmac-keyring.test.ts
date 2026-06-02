import { describe, it, expect } from 'vitest';
import { createHmac } from 'node:crypto';
import { HmacKeyring } from '../src/hmac-keyring.js';

const A = 'a'.repeat(64);
const B = 'b'.repeat(64);
const C = 'c'.repeat(64);

describe('HmacKeyring', () => {
  it('signs with the active key', () => {
    const ring = new HmacKeyring({ active: A });
    const sig = ring.sign('hello');
    const expected = createHmac('sha256', Buffer.from(A, 'hex')).update('hello').digest('hex');
    expect(sig).toBe(expected);
  });

  it('verifies a signature produced with the active key', () => {
    const ring = new HmacKeyring({ active: A, previous: [B] });
    const sig = ring.sign('payload');
    const meta = ring.verify('payload', sig);
    expect(meta).toEqual({ index: 0, isActive: true });
  });

  it('verifies a signature produced with a previous key', () => {
    const sigB = createHmac('sha256', Buffer.from(B, 'hex')).update('payload').digest('hex');
    const ring = new HmacKeyring({ active: A, previous: [B, C] });
    const meta = ring.verify('payload', sigB);
    expect(meta).toEqual({ index: 1, isActive: false });
  });

  it('rejects unknown signatures', () => {
    const sigD = createHmac('sha256', Buffer.from('d'.repeat(64), 'hex'))
      .update('payload')
      .digest('hex');
    const ring = new HmacKeyring({ active: A, previous: [B] });
    expect(ring.verify('payload', sigD)).toBeNull();
  });

  it('rejects malformed signatures without throwing', () => {
    const ring = new HmacKeyring({ active: A });
    expect(ring.verify('payload', '')).toBeNull();
    expect(ring.verify('payload', 'zz')).toBeNull();
    expect(ring.verify('payload', 'g'.repeat(64))).toBeNull();
  });

  it('parses a comma-separated previous list', () => {
    const ring = new HmacKeyring({ active: A, previous: `${B}, ${C}` });
    expect(ring.size()).toBe(3);
  });

  it('rejects invalid active keys at construction', () => {
    expect(() => new HmacKeyring({ active: 'too-short' })).toThrow();
    expect(() => new HmacKeyring({ active: 'g'.repeat(64) })).toThrow();
  });

  it('rejects invalid previous keys at construction', () => {
    expect(() => new HmacKeyring({ active: A, previous: ['short'] })).toThrow();
  });
});
