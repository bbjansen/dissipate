import { describe, expect, it, vi } from 'vitest';
import { MessageSigner } from './message.signer';
import { RabbitmqSigningKeyLoader } from './rabbitmq-signing-key.loader';

function fakeLoader(opts: { key?: Buffer | null; keyId?: string; required?: boolean }) {
  return {
    key: opts.key ?? null,
    keyId: opts.keyId ?? '',
    required: opts.required ?? false,
  } as unknown as RabbitmqSigningKeyLoader;
}

describe('MessageSigner', () => {
  it('returns null when signing is disabled and not required', () => {
    const signer = new MessageSigner(fakeLoader({ key: null, required: false }));
    expect(signer.buildHeaders(Buffer.from('body'))).toBeNull();
  });

  it('throws when signing is required but no key is available', () => {
    const signer = new MessageSigner(fakeLoader({ key: null, required: true }));
    expect(() => signer.buildHeaders(Buffer.from('body'))).toThrowError(/refusing to publish/);
  });

  it('produces deterministic signature shape with HMAC-SHA256 over timestamp\\nnonce\\nbody', () => {
    const key = Buffer.alloc(32, 7);
    vi.spyOn(Date.prototype, 'toISOString').mockReturnValue('2026-01-02T03:04:05.000Z');
    const signer = new MessageSigner(fakeLoader({ key, keyId: 'abcd1234' }));
    const headers = signer.buildHeaders(Buffer.from('payload'))!;

    expect(headers['x-timestamp']).toBe('2026-01-02T03:04:05Z');
    expect(headers['x-key-id']).toBe('abcd1234');
    expect(headers['x-signature']).toMatch(/^[0-9a-f]{64}$/);
    expect(headers['x-nonce']).toMatch(/^[0-9a-f]{32}$/);

    vi.restoreAllMocks();
  });

  it('omits x-key-id when keyId is empty', () => {
    const key = Buffer.alloc(32, 1);
    const signer = new MessageSigner(fakeLoader({ key, keyId: '' }));
    const headers = signer.buildHeaders(Buffer.from('payload'))!;
    expect(headers['x-key-id']).toBeUndefined();
  });
});
