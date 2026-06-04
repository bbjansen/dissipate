import { afterEach, describe, expect, it, vi } from 'vitest';
import { XApiClient } from '../../../src/app/modules/x-auth/x-api.client';

function buildClient(): XApiClient {
  const config = {
    getOrThrow: (k: string) => {
      if (k === 'X_CLIENT_ID') return 'cid';
      if (k === 'X_CLIENT_SECRET') return 'csec';
      if (k === 'X_CALLBACK_URL') return 'https://app.test/cb';
      throw new Error(`unexpected key ${k}`);
    },
  };
  return new XApiClient(config as never);
}

describe('XApiClient', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('buildAuthorizeUrl encodes state + challenge + redirect_uri', () => {
    const client = buildClient();
    const url = client.buildAuthorizeUrl('state-x', 'challenge-y');
    expect(url).toContain('client_id=cid');
    expect(url).toContain('state=state-x');
    expect(url).toContain('code_challenge=challenge-y');
    expect(url).toContain('redirect_uri=https%3A%2F%2Fapp.test%2Fcb');
    expect(url).toContain('code_challenge_method=S256');
  });

  it('generateCodeChallenge returns a base64url-encoded SHA-256 digest', async () => {
    const client = buildClient();
    const challenge = await client.generateCodeChallenge('verifier');
    expect(challenge).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(challenge.length).toBeGreaterThan(10);
  });

  it('exchangeCodeForTokens posts to X token endpoint and maps the response', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ access_token: 'a', refresh_token: 'r', expires_in: 3600 }),
    } as unknown as Response);

    const client = buildClient();
    const tokens = await client.exchangeCodeForTokens('code', 'verifier');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(tokens.access_token).toBe('a');
    expect(tokens.refresh_token).toBe('r');
    expect(tokens.expires_at).toBeGreaterThan(Date.now());
  });

  it('exchangeCodeForTokens throws UnauthorizedException on non-2xx', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      status: 401,
      text: async () => 'bad',
    } as unknown as Response);

    const client = buildClient();
    await expect(client.exchangeCodeForTokens('c', 'v')).rejects.toThrow(/X tokens/);
  });

  it('fetchProfile returns the data envelope from X', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ data: { id: '1', username: 'me', name: 'Me' } }),
    } as unknown as Response);

    const client = buildClient();
    const profile = await client.fetchProfile('token');
    expect(profile).toEqual({ id: '1', username: 'me', name: 'Me' });
  });

  it('fetchProfile throws UnauthorizedException on non-2xx', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      status: 403,
      text: async () => 'denied',
    } as unknown as Response);

    const client = buildClient();
    await expect(client.fetchProfile('token')).rejects.toThrow(/profile/);
  });
});
