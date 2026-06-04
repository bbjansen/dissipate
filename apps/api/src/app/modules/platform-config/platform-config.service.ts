// apps/api/src/app/modules/platform-config/platform-config.service.ts
import { Injectable, NotFoundException } from '@nestjs/common';

@Injectable()
export class PlatformConfigService {
  constructor(
    private readonly db: any,
    private readonly gateway: any
  ) {}

  async getCurrentConfig(platform: string) {
    const config = await this.db.findCurrentConfig(platform);
    if (!config) throw new NotFoundException(`No config found for platform '${platform}'`);
    return config;
  }

  async saveConfig(dto: { platform: string; version: string; selectors: Record<string, string> }) {
    const saved = await this.db.saveConfig(dto);
    await this.gateway.broadcastConfigPush(dto.platform, saved);
    return saved;
  }
}
