// apps/api/src/app/modules/platform-config/platform-config.controller.ts
import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiTags, ApiSecurity } from '@nestjs/swagger';
import { ApiKeyGuard } from '../../../../../../libs/common/guards/api-key.guard';
import { Roles } from '../../../../../../libs/common/decorators/roles.decorator';
import { Public } from '../../../../../../libs/common/decorators/public.decorator';
import { PlatformConfigService } from './platform-config.service';

@ApiTags('Platform Config')
@Controller({ path: 'platform-configs', version: '1' })
export class PlatformConfigController {
  constructor(private readonly configService: PlatformConfigService) {}

  @Public()
  @Get(':platform/current')
  @UseGuards(ApiKeyGuard)
  @Roles('collector', 'analyst', 'guardian', 'staff')
  getCurrentConfig(@Param('platform') platform: string) {
    return this.configService.getCurrentConfig(platform);
  }

  @Post()
  @Roles('staff')
  saveConfig(@Body() dto: { platform: string; version: string; selectors: Record<string, string> }) {
    return this.configService.saveConfig(dto);
  }
}
