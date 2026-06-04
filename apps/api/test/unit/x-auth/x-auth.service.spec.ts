import { describe, expect, it, vi } from 'vitest';
import { XAuthService } from '../../../src/app/modules/x-auth/x-auth.service';

function buildService(
  overrides: Partial<{
    consumeAuthState: any;
    consumeOneTimeCode: any;
    apiExchange: any;
    apiProfile: any;
    upsert: any;
    issue: any;
    rotate: any;
    findById: any;
    updatePrefs: any;
    register: any;
  }>
) {
  const stateStore = {
    saveAuthState: vi.fn(),
    consumeAuthState: vi.fn(
      overrides.consumeAuthState ?? (async () => ({ code_verifier: 'verifier' }))
    ),
    saveOneTimeCode: vi.fn(),
    consumeOneTimeCode: vi.fn(overrides.consumeOneTimeCode ?? (async () => null)),
  };
  const apiClient = {
    buildAuthorizeUrl: vi.fn(() => 'https://x.test/authorize'),
    generateCodeChallenge: vi.fn(async () => 'challenge'),
    exchangeCodeForTokens: vi.fn(
      overrides.apiExchange ??
        (async () => ({ access_token: 'a', refresh_token: 'r', expires_at: 0 }))
    ),
    fetchProfile: vi.fn(
      overrides.apiProfile ?? (async () => ({ id: 'x-1', username: 'me', name: 'Me' }))
    ),
  };
  const sessionIssuer = {
    issue: vi.fn(
      overrides.issue ?? (async () => ({ access_token: 'jwt-a', refresh_token: 'jwt-r' }))
    ),
    rotate: vi.fn(overrides.rotate ?? (async () => ({ sub: 'u-1' }))),
    revoke: vi.fn(async () => undefined),
  };
  const userGateway = {
    upsertFromProfile: vi.fn(
      overrides.upsert ??
        (async () => ({
          user: { id: 'u-1', x_handle: 'me', role: 'community', collector_tier: 1 },
        }))
    ),
    findById: vi.fn(
      overrides.findById ??
        (async () => ({ id: 'u-1', x_handle: 'me', role: 'community', collector_tier: 1 }))
    ),
    updatePreferences: vi.fn(overrides.updatePrefs ?? (async () => undefined)),
    registerCollector: vi.fn(
      overrides.register ?? (async () => ({ collector_key: 'dsp_col_xyz' }))
    ),
  };
  const config = { getOrThrow: () => 'https://dashboard.test' };
  return {
    service: new XAuthService(
      stateStore as any,
      apiClient as any,
      sessionIssuer as any,
      userGateway as any,
      config as never
    ),
    stateStore,
    apiClient,
    sessionIssuer,
    userGateway,
  };
}

describe('XAuthService', () => {
  it('generateAuthUrl persists PKCE state and returns the X authorize URL', async () => {
    const { service, stateStore, apiClient } = buildService({});
    const url = await service.generateAuthUrl();
    expect(url).toBe('https://x.test/authorize');
    expect(stateStore.saveAuthState).toHaveBeenCalledTimes(1);
    expect(apiClient.buildAuthorizeUrl).toHaveBeenCalledTimes(1);
  });

  it('handleCallback validates state, persists profile, issues session, returns redirect URL', async () => {
    const { service, stateStore, sessionIssuer, userGateway } = buildService({});
    const url = await service.handleCallback('code', 'state-x');

    expect(stateStore.consumeAuthState).toHaveBeenCalledWith('state-x');
    expect(userGateway.upsertFromProfile).toHaveBeenCalledTimes(1);
    expect(sessionIssuer.issue).toHaveBeenCalledTimes(1);
    expect(stateStore.saveOneTimeCode).toHaveBeenCalledTimes(1);
    expect(url).toMatch(/^https:\/\/dashboard\.test\/auth\/x\/callback\?code=/);
  });

  it('handleCallback throws on invalid OAuth state', async () => {
    const { service } = buildService({ consumeAuthState: async () => null });
    await expect(service.handleCallback('code', 'bad')).rejects.toThrow(/Invalid or expired/);
  });

  it('exchangeOneTimeCode forwards to the state store', async () => {
    const otc = { access_token: 'jwt-a', refresh_token: 'jwt-r' };
    const { service } = buildService({ consumeOneTimeCode: async () => otc });
    const result = await service.exchangeOneTimeCode('otc-1');
    expect(result).toEqual(otc);
  });

  it('refresh rotates and re-issues a session for the resolved user', async () => {
    const { service, sessionIssuer, userGateway } = buildService({});
    const tokens = await service.refresh('refresh-token');
    expect(sessionIssuer.rotate).toHaveBeenCalledWith('refresh-token');
    expect(userGateway.findById).toHaveBeenCalledWith('u-1');
    expect(sessionIssuer.issue).toHaveBeenCalledTimes(1);
    expect(tokens).toEqual({ access_token: 'jwt-a', refresh_token: 'jwt-r' });
  });

  it('refresh throws when user no longer exists', async () => {
    const { service } = buildService({ findById: async () => null });
    await expect(service.refresh('refresh-token')).rejects.toThrow(/User not found/);
  });

  it('logout revokes through the session issuer', async () => {
    const { service, sessionIssuer } = buildService({});
    await service.logout('jti-1');
    expect(sessionIssuer.revoke).toHaveBeenCalledWith('jti-1');
  });

  it('getProfile forwards to the user gateway', async () => {
    const { service, userGateway } = buildService({});
    await service.getProfile('u-9');
    expect(userGateway.findById).toHaveBeenCalledWith('u-9');
  });

  it('updatePreferences forwards to the user gateway', async () => {
    const { service, userGateway } = buildService({});
    await service.updatePreferences('u-9', { lang: 'en' });
    expect(userGateway.updatePreferences).toHaveBeenCalledWith('u-9', { lang: 'en' });
  });

  it('registerCollector forwards to the user gateway', async () => {
    const { service, userGateway } = buildService({});
    const result = await service.registerCollector('u-9');
    expect(userGateway.registerCollector).toHaveBeenCalledWith('u-9');
    expect(result.collector_key).toBe('dsp_col_xyz');
  });
});
