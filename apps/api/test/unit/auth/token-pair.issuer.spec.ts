import { describe, expect, it, vi } from 'vitest';
import { TokenPairIssuer } from '../../../src/app/modules/auth/token-pair.issuer';

describe('TokenPairIssuer', () => {
  it('issues access + refresh + TTL metadata for an account', async () => {
    const tokenService = {
      issueTokenPair: vi.fn().mockResolvedValue({ access_token: 'a', refresh_token: 'r' }),
    };
    const issuer = new TokenPairIssuer(tokenService as never);
    const result = await issuer.issue({
      id: 'u-1',
      role: 'analyst',
      trust_score_band: 'B',
    });

    expect(result.access_token).toBe('a');
    expect(result.refresh_token).toBe('r');
    expect(result.access_expires_in).toBe(15 * 60);
    expect(result.refresh_expires_in).toBe(7 * 24 * 3600);
    expect(tokenService.issueTokenPair).toHaveBeenCalledWith({
      sub: 'u-1',
      role: 'analyst',
      trust_score_band: 'B',
    });
  });

  it('defaults trust_score_band to "C" when not provided', async () => {
    const tokenService = {
      issueTokenPair: vi.fn().mockResolvedValue({ access_token: 'a', refresh_token: 'r' }),
    };
    const issuer = new TokenPairIssuer(tokenService as never);
    await issuer.issue({ id: 'u-1', role: 'guardian' });
    expect(tokenService.issueTokenPair.mock.calls[0]![0].trust_score_band).toBe('C');
  });
});
