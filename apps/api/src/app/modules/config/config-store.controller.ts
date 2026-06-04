import { Controller, Get, Put, Param, Body, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Roles } from '@dissipate/common/decorators/roles.decorator';
import { ConfigStoreRepository } from './config-store.repository';

/**
 * Runtime feature flags, integration settings, detection thresholds,
 * and scoring weights. Admin-only — community users have no reason to
 * see or change these tunables.
 */
@Roles('staff')
@ApiTags('Config')
@Controller({ path: 'config', version: '1' })
export class ConfigStoreController {
  constructor(private readonly repo: ConfigStoreRepository) {}

  @Get()
  getAll(@Query('category') category?: string) {
    return this.repo.getAll(category);
  }

  @Get(':key')
  getByKey(@Param('key') key: string) {
    return this.repo.getByKey(key);
  }

  @Put(':key')
  upsert(@Param('key') key: string, @Body() body: { value: unknown; description?: string }) {
    return this.repo.upsert(key, body.value, body.description);
  }
}
