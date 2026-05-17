// apps/api/src/app/modules/platform-config/platform-config.controller.ts
import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiKeyGuard } from '../../../../../../libs/common/guards/api-key.guard';
import { JwtAuthGuard } from '../../../../../../libs/common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../../../../libs/common/guards/roles.guard';
import { Roles } from '../../../../../../libs/common/decorators/roles.decorator';
import { PlatformConfigService } from './platform-config.service';

@Controller({ path: 'platform-configs', version: '1' })
export class PlatformConfigController {
  constructor(private readonly configService: PlatformConfigService) {}

  @Get(':platform/current')
  @UseGuards(ApiKeyGuard, RolesGuard)
  @Roles('collector', 'analyst', 'guardian', 'staff')
  getCurrentConfig(@Param('platform') platform: string) {
    return this.configService.getCurrentConfig(platform);
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('staff')
  saveConfig(@Body() dto: { platform: string; version: string; selectors: Record<string, string> }) {
    return this.configService.saveConfig(dto);
  }
}
