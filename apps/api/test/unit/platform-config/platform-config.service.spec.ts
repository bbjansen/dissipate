// tests/unit/platform-config/platform-config.service.spec.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { PlatformConfigService } from '../../../src/app/modules/platform-config/platform-config.service';

const mockDb = {
  findCurrentConfig: vi.fn(),
  saveConfig: vi.fn(),
};
const mockGateway = { broadcastConfigPush: vi.fn() };

describe('PlatformConfigService', () => {
  let service: PlatformConfigService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new PlatformConfigService(mockDb as any, mockGateway as any);
  });

  it('returns current config for a platform', async () => {
    mockDb.findCurrentConfig.mockResolvedValue({
      platform: 'twitter',
      version: '2.3.1',
      selectors: { post: '.tweet' },
      updated_at: '2026-05-01',
    });
    const result = await service.getCurrentConfig('twitter');
    expect(result.platform).toBe('twitter');
    expect(result.selectors).toBeDefined();
  });

  it('throws NotFoundException when platform has no config', async () => {
    mockDb.findCurrentConfig.mockResolvedValue(null);
    await expect(service.getCurrentConfig('mastodon')).rejects.toThrow(NotFoundException);
  });

  it('saves config and broadcasts config_push to connected extensions', async () => {
    const config = { platform: 'twitter', version: '2.4.0', selectors: { post: '.tweet-v2' } };
    mockDb.saveConfig.mockResolvedValue({ ...config, updated_at: '2026-05-17T00:00:00Z' });
    await service.saveConfig(config);
    expect(mockGateway.broadcastConfigPush).toHaveBeenCalledWith('twitter', expect.any(Object));
  });
});
