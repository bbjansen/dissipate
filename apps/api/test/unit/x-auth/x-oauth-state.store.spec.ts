import { describe, expect, it, vi } from 'vitest';
import { XOauthStateStore } from '../../../src/app/modules/x-auth/x-oauth-state.store';

function fakeRedis() {
  const store = new Map<string, string>();
  return {
    set: vi.fn(async (k: string, v: string) => {
      store.set(k, v);
      return 'OK';
    }),
    get: vi.fn(async (k: string) => store.get(k) ?? null),
    del: vi.fn(async (k: string) => store.delete(k)),
    _store: store,
  };
}

describe('XOauthStateStore', () => {
  it('saves and consumes PKCE state once', async () => {
    const redis = fakeRedis();
    const store = new XOauthStateStore(redis as any);

    await store.saveAuthState('state-1', 'verifier-1');
    expect(redis.set).toHaveBeenCalledWith(
      'x-oauth:state-1',
      JSON.stringify({ code_verifier: 'verifier-1' }),
      'EX',
      300
    );

    const first = await store.consumeAuthState('state-1');
    expect(first).toEqual({ code_verifier: 'verifier-1' });

    // Second consume returns null (the underlying value is gone)
    const second = await store.consumeAuthState('state-1');
    expect(second).toBeNull();
  });

  it('returns null for unknown auth state', async () => {
    const redis = fakeRedis();
    const store = new XOauthStateStore(redis as any);
    const result = await store.consumeAuthState('missing');
    expect(result).toBeNull();
    expect(redis.del).not.toHaveBeenCalled();
  });

  it('saves and consumes a one-time code', async () => {
    const redis = fakeRedis();
    const store = new XOauthStateStore(redis as any);
    const tokens = { access_token: 'a', refresh_token: 'r' };

    await store.saveOneTimeCode('otc-1', tokens);
    expect(redis.set).toHaveBeenCalledWith('x-otc:otc-1', JSON.stringify(tokens), 'EX', 60);

    const result = await store.consumeOneTimeCode('otc-1');
    expect(result).toEqual(tokens);
    const second = await store.consumeOneTimeCode('otc-1');
    expect(second).toBeNull();
  });
});
