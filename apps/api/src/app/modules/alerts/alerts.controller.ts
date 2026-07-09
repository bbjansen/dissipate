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
import { AlertsListQueryDto } from './dto/alerts-query.dto';
import { Roles } from '../auth/decorators/roles.decorator';
import { RoleGuard } from '../auth/guards/role.guard';

/** Minimal shape of the authenticated request populated by the JWT strategy. */
interface AuthedRequest {
  user: { sub: string };
}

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
  findAll(@Query() query: AlertsListQueryDto) {
    return this.repo.findAll({
      page: query.page ?? 1,
      limit: query.limit ?? 25,
      ...(query.severity !== undefined ? { severity: query.severity } : {}),
      ...(query.type !== undefined ? { type: query.type } : {}),
      ...(query.since !== undefined ? { since: query.since } : {}),
    });
  }

  /**
   * Aggregated alert stats (severity counts + trend, hourly timeline, response
   * latency, geo). Part of the public free dashboard, like the listing. Lets the
   * stat/timeline/response/geo widgets count over the full set instead of
   * fetching capped rows and summing client-side.
   */
  @Public()
  @Get('stats')
  @ApiOperation({ summary: 'Aggregated alert statistics over a rolling window' })
  getStats(@Query('hours', new DefaultValuePipe(24), ParseIntPipe) hours: number) {
    const clamped = Math.min(Math.max(hours, 1), 168);
    return this.repo.getStats(clamped);
  }

  @Post(':id/acknowledge')
  @UseGuards(RoleGuard)
  @Roles('analyst', 'guardian', 'staff')
  @ApiOperation({ summary: 'Acknowledge an alert' })
  async acknowledge(@Param('id') id: string, @Request() req: AuthedRequest) {
    const result = await this.repo.acknowledge(id, req.user.sub);
    if (!result) throw new NotFoundException(`Alert ${id} not found`);
    return result;
  }

  @Post(':id/dismiss')
  @UseGuards(RoleGuard)
  @Roles('guardian', 'staff')
  async dismiss(@Param('id') id: string, @Request() req: AuthedRequest) {
    const result = await this.repo.dismiss(id, req.user.sub);
    if (!result) throw new NotFoundException(`Alert ${id} not found`);
    return result;
  }
}
