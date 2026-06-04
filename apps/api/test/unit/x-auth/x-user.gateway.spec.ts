import { describe, expect, it, vi } from 'vitest';
import { XUserGateway } from '../../../src/app/modules/x-auth/x-user.gateway';

function buildGateway(
  overrides: Partial<{ upsert: any; findById: any; updatePrefs: any; register: any; encrypt: any }>
) {
  const repo = {
    upsertByXUserId: vi.fn(
      overrides.upsert ?? (async (d: any) => ({ id: 'u-1', x_user_id: d.x_user_id }))
    ),
    findById: vi.fn(overrides.findById ?? (async (id: string) => ({ id, x_handle: 'me' }))),
    updatePreferences: vi.fn(overrides.updatePrefs ?? (async () => undefined)),
    registerCollector: vi.fn(
      overrides.register ?? (async () => ({ id: 'u-1', collector_id: 'c-1' }))
    ),
  };
  const crypto = {
    encryptTokens: vi.fn(overrides.encrypt ?? (() => 'enc')),
  };
  const config = {
    getOrThrow: () => '0'.repeat(64),
  };
  return {
    gateway: new XUserGateway(repo as any, crypto as any, config as never),
    repo,
    crypto,
  };
}

describe('XUserGateway', () => {
  it('upsertFromProfile encrypts tokens and forwards mapped payload to the repo', async () => {
    const { gateway, repo, crypto } = buildGateway({});
    const result = await gateway.upsertFromProfile(
      {
        id: 'x-1',
        username: 'me',
        name: 'Me',
        verified: true,
        public_metrics: {
          followers_count: 10,
          following_count: 5,
          tweet_count: 7,
          listed_count: 1,
          like_count: 2,
        },
      },
      { access_token: 'a', refresh_token: 'r', expires_at: 0 }
    );

    expect(result.user.id).toBe('u-1');
    expect(crypto.encryptTokens).toHaveBeenCalledWith({
      access_token: 'a',
      refresh_token: 'r',
      expires_at: 0,
    });
    const arg = repo.upsertByXUserId.mock.calls[0]![0] as {
      x_user_id: string;
      x_tokens_encrypted: string;
      x_verified: boolean;
      x_followers_count: number;
    };
    expect(arg.x_user_id).toBe('x-1');
    expect(arg.x_tokens_encrypted).toBe('enc');
    expect(arg.x_verified).toBe(true);
    expect(arg.x_followers_count).toBe(10);
  });

  it('findById forwards to the repo', async () => {
    const { gateway, repo } = buildGateway({});
    const user = await gateway.findById('u-2');
    expect(user).toEqual({ id: 'u-2', x_handle: 'me' });
    expect(repo.findById).toHaveBeenCalledWith('u-2');
  });

  it('updatePreferences forwards to the repo', async () => {
    const { gateway, repo } = buildGateway({});
    await gateway.updatePreferences('u-3', { theme: 'dark' });
    expect(repo.updatePreferences).toHaveBeenCalledWith('u-3', { theme: 'dark' });
  });

  it('registerCollector generates a dsp_col_ key, hashes with pepper, and persists', async () => {
    const { gateway, repo } = buildGateway({});
    const result = await gateway.registerCollector('u-4');
    expect(result.collector_key).toMatch(/^dsp_col_[0-9a-f]{48}$/);
    expect(repo.registerCollector).toHaveBeenCalledTimes(1);
    const [userId, lookupHash] = repo.registerCollector.mock.calls[0]!;
    expect(userId).toBe('u-4');
    expect(lookupHash).toMatch(/^[0-9a-f]+$/);
  });
});
