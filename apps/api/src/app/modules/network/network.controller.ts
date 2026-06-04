import {
  Controller,
  Get,
  Query,
  DefaultValuePipe,
  ParseIntPipe,
  ParseFloatPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Public } from '@dissipate/common/decorators/public.decorator';
import { NetworkRepository } from './network.repository';

/**
 * The coordination network graph is part of the public free dashboard.
 * JwtAuthGuard + RolesGuard run as APP_GUARD globally; @Public() opts
 * this endpoint out of the auth check.
 */
@Public()
@ApiTags('Network')
@Controller({ path: 'network', version: '1' })
export class NetworkController {
  constructor(private readonly repo: NetworkRepository) {}

  @Get('graph')
  @ApiOperation({ summary: 'Get coordination network graph data' })
  getGraph(
    @Query('min_weight', new DefaultValuePipe(0.5), ParseFloatPipe) minWeight: number,
    @Query('hours', new DefaultValuePipe(24), ParseIntPipe) hours: number,
    @Query('limit', new DefaultValuePipe(500), ParseIntPipe) limit: number,
    @Query('from_date') fromDate?: string,
    @Query('to_date') toDate?: string
  ) {
    return this.repo.getGraph({
      min_weight: minWeight,
      hours,
      limit,
      ...(fromDate !== undefined ? { from_date: fromDate } : {}),
      ...(toDate !== undefined ? { to_date: toDate } : {}),
    });
  }
}
