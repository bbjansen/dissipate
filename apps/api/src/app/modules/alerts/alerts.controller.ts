import {
  Controller,
  Get,
  Post,
  Param,
  Query,
  Request,
  NotFoundException,
  ParseIntPipe,
  DefaultValuePipe,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Public } from '@dissipate/common/decorators/public.decorator';
import { AlertsRepository } from './alerts.repository';
import { Roles } from '../auth/decorators/roles.decorator';
import { RoleGuard } from '../auth/guards/role.guard';

@ApiTags('Alerts')
@Controller({ path: 'alerts', version: '1' })
export class AlertsController {
  constructor(private readonly repo: AlertsRepository) {}

  /**
   * Alerts listing is part of the public free dashboard. Acknowledge/dismiss
   * actions remain role-gated below.
   */
  @Public()
  @Get()
  @ApiOperation({ summary: 'List alerts with pagination and filtering' })
  findAll(
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(25), ParseIntPipe) limit: number,
    @Query('severity') severity?: string,
    @Query('type') type?: string,
    @Query('since') since?: string
  ) {
    return this.repo.findAll({
      page,
      limit,
      ...(severity !== undefined ? { severity } : {}),
      ...(type !== undefined ? { type } : {}),
      ...(since !== undefined ? { since } : {}),
    });
  }

  @Post(':id/acknowledge')
  @UseGuards(RoleGuard)
  @Roles('analyst', 'guardian', 'staff')
  @ApiOperation({ summary: 'Acknowledge an alert' })
  async acknowledge(@Param('id') id: string, @Request() req: any) {
    const result = await this.repo.acknowledge(id, req.user.sub);
    if (!result) throw new NotFoundException(`Alert ${id} not found`);
    return result;
  }

  @Post(':id/dismiss')
  @UseGuards(RoleGuard)
  @Roles('guardian', 'staff')
  async dismiss(@Param('id') id: string, @Request() req: any) {
    const result = await this.repo.dismiss(id, req.user.sub);
    if (!result) throw new NotFoundException(`Alert ${id} not found`);
    return result;
  }
}
