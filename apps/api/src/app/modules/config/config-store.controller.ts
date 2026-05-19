import { Controller, Get, Put, Param, Body, Query } from '@nestjs/common';
import { Public } from '../../../../../../libs/common/decorators/public.decorator';
import { ConfigStoreRepository } from './config-store.repository';

@Public()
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
