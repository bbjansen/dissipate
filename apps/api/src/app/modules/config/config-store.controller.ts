import { Controller, Get, Put, Param, Body, Query } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { Public } from '../../../../../../libs/common/decorators/public.decorator';
import { CommunityAuth } from '../../../../../../libs/common/decorators/community-auth.decorator';
import { ConfigStoreRepository } from './config-store.repository';

@ApiTags('Config')
@Controller({ path: 'config', version: '1' })
export class ConfigStoreController {
  constructor(private readonly repo: ConfigStoreRepository) {}

  @Public()
  @Get()
  getAll(@Query('category') category?: string) {
    return this.repo.getAll(category);
  }

  @Public()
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
