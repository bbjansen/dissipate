import { describe, expect, it, vi } from 'vitest';
import { XSessionIssuer } from '../../../src/app/modules/x-auth/x-session.issuer';

function buildIssuer(
  overrides: Partial<{ issue: any; verify: any; validate: any; rotate: any; revoke: any }>
) {
  const tokenService = {
    issueTokenPair: vi.fn(
      overrides.issue ?? (async () => ({ access_token: 'a', refresh_token: 'r' }))
    ),
    validateRefreshJti: vi.fn(overrides.validate ?? (async () => 'user-1')),
    rotateRefresh: vi.fn(overrides.rotate ?? (async () => undefined)),
    revokeAccess: vi.fn(overrides.revoke ?? (async () => undefined)),
  };
  const jwtService = {
    verify: vi.fn(overrides.verify ?? (() => ({ sub: 'user-1', jti: 'jti-1' }))),
  };
  return {
    issuer: new XSessionIssuer(tokenService as any, jwtService as any),
    tokenService,
    jwtService,
  };
}

describe('XSessionIssuer', () => {
  it('issue delegates to TokenService.issueTokenPair with the right shape', async () => {
    const { issuer, tokenService } = buildIssuer({});
    const tokens = await issuer.issue({
      sub: 'u',
      role: 'community' as any,
      extraClaims: { x_handle: 'me' },
    });
    expect(tokens).toEqual({ access_token: 'a', refresh_token: 'r' });
    expect(tokenService.issueTokenPair).toHaveBeenCalledWith({
      sub: 'u',
      role: 'community',
      trust_score_band: 'C',
      extraClaims: { x_handle: 'me' },
    });
  });

  it('rotate verifies, validates, rotates and returns the sub', async () => {
    const { issuer, tokenService, jwtService } = buildIssuer({});
    const result = await issuer.rotate('jwt');
    expect(result).toEqual({ sub: 'user-1' });
    expect(jwtService.verify).toHaveBeenCalledWith('jwt', { algorithms: ['RS256'] });
    expect(tokenService.validateRefreshJti).toHaveBeenCalledWith('jti-1');
    expect(tokenService.rotateRefresh).toHaveBeenCalledWith('jti-1');
  });

  it('rotate throws when JWT verify fails', async () => {
    const { issuer } = buildIssuer({
      verify: () => {
        throw new Error('bad');
      },
    });
    await expect(issuer.rotate('jwt')).rejects.toThrow(/Invalid refresh token/);
  });

  it('rotate throws when JTI is not live in Redis', async () => {
    const { issuer } = buildIssuer({ validate: async () => null });
    await expect(issuer.rotate('jwt')).rejects.toThrow(/revoked or expired/);
  });

  it('revoke forwards to TokenService.revokeAccess', async () => {
    const { issuer, tokenService } = buildIssuer({});
    await issuer.revoke('jti-2');
    expect(tokenService.revokeAccess).toHaveBeenCalledWith('jti-2');
  });
});
