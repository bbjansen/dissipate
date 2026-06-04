import { afterEach, describe, expect, it, vi } from 'vitest';
import { XCommunityTokenRefresher } from '../../../src/app/modules/x-auth/x-community-token.refresher';

function build() {
  const repo = { updateSyncState: vi.fn().mockResolvedValue(undefined) };
  const crypto = { encryptTokens: vi.fn(() => 'enc') };
  const config = {
    getOrThrow: (k: string) => {
      if (k === 'X_CLIENT_ID') return 'cid';
      if (k === 'X_CLIENT_SECRET') return 'csec';
      throw new Error(`unexpected ${k}`);
    },
  };
  return {
    refresher: new XCommunityTokenRefresher(config as never, repo as never, crypto as never),
    repo,
    crypto,
  };
}

const USER = { id: 'u-1', x_user_id: 'x-1' };

describe('XCommunityTokenRefresher', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns the new access token and persists encrypted tokens on success', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ access_token: 'new-a', refresh_token: 'new-r', expires_in: 3600 }),
    } as never);

    const { refresher, repo, crypto } = build();
    const result = await refresher.refresh({
      user: USER as never,
      refreshToken: 'old-r',
      failureMarker: 'tweet_sync_error',
    });

    expect(result).toBe('new-a');
    expect(crypto.encryptTokens).toHaveBeenCalledTimes(1);
    expect(repo.updateSyncState).toHaveBeenCalledWith('u-1', { x_tokens_encrypted: 'enc' });
  });

  it('stamps the failure marker and returns null when the API rejects the refresh token', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: false, status: 401 } as never);

    const { refresher, repo } = build();
    const result = await refresher.refresh({
      user: USER as never,
      refreshToken: 'old-r',
      failureMarker: 'graph_sync_error',
    });

    expect(result).toBeNull();
    expect(repo.updateSyncState).toHaveBeenCalledWith('u-1', {
      graph_sync_error: 'token_revoked',
    });
  });
});
