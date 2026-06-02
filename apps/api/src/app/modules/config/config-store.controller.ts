import { Controller, Get, Put, Param, Body, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CommunityAuth } from '@dissipate/common/decorators/community-auth.decorator';
import { ConfigStoreRepository } from './config-store.repository';

/**
 * The system_config store contains runtime feature flags, integration
 * settings, and operational tunables. Anonymous reads would let
 * adversaries fingerprint our defenses (e.g., detection thresholds,
 * scoring weights). Require authentication for all access.
 * JwtAuthGuard + RolesGuard run as APP_GUARD globally.
 */
@ApiTags('Config')
@Controller({ path: 'config', version: '1' })
export class ConfigStoreController {
  constructor(private readonly repo: ConfigStoreRepository) {}

  @CommunityAuth()
  @Get()
  getAll(@Query('category') category?: string) {
    return this.repo.getAll(category);
  }

  @CommunityAuth()
  @Get(':key')
  getByKey(@Param('key') key: string) {
    return this.repo.getByKey(key);
  }

  @CommunityAuth()
  @Put(':key')
  upsert(@Param('key') key: string, @Body() body: { value: unknown; description?: string }) {
    return this.repo.upsert(key, body.value, body.description);
  }
}
