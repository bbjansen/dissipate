import {
  Controller, Get, Param, Query, NotFoundException,
  ParseIntPipe, DefaultValuePipe, UseGuards,
} from '@nestjs/common';
import { Public } from '../../../../../../libs/common/decorators/public.decorator';
import { AccountsRepository } from './accounts.repository';
import { Roles } from '../auth/decorators/roles.decorator';
import { RoleGuard } from '../auth/guards/role.guard';

@Public()
@Controller({ path: 'accounts', version: '1' })
export class AccountsController {
  constructor(private readonly repo: AccountsRepository) {}

  @Get()
  findAll(
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(25), ParseIntPipe) limit: number,
    @Query('sort') sort?: string,
    @Query('order') order?: string,
    @Query('min_score') minScore?: string,
    @Query('min_coordination_score') minCoordinationScore?: string,
    @Query('platform') platform?: string,
  ) {
    return this.repo.findAll({
      page,
      limit,
      sort: sort as any,
      order: order as any,
      ...(minScore !== undefined ? { min_score: parseFloat(minScore) } : {}),
      ...(minCoordinationScore !== undefined ? { min_coordination_score: parseFloat(minCoordinationScore) } : {}),
      ...(platform !== undefined ? { platform } : {}),
    });
  }

  @Get(':id')
  async findById(@Param('id') id: string) {
    const account = await this.repo.findById(id);
    if (!account) throw new NotFoundException(`Account ${id} not found`);
    return account;
  }

  @Get(':id/observations')
  @UseGuards(RoleGuard)
  @Roles('analyst', 'guardian', 'staff')
  getObservations(
    @Param('id') id: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(25), ParseIntPipe) limit: number,
  ) {
    return this.repo.getObservations(id, { page, limit });
  }

  @Get(':id/edges')
  @UseGuards(RoleGuard)
  @Roles('analyst', 'guardian', 'staff')
  getEdges(@Param('id') id: string) {
    return this.repo.getEdges(id);
  }

  @Get(':id/score-history')
  getScoreHistory(@Param('id') id: string) {
    return this.repo.getScoreHistory(id);
  }

  @Get(':id/campaigns')
  @UseGuards(RoleGuard)
  @Roles('analyst', 'guardian', 'staff')
  getCampaigns(@Param('id') id: string) {
    return this.repo.findCampaignsForAccount(id);
  }

  @Get(':id/entities')
  @UseGuards(RoleGuard)
  @Roles('analyst', 'guardian', 'staff')
  getEntities(@Param('id') id: string) {
    return this.repo.getEntities(id);
  }
}
