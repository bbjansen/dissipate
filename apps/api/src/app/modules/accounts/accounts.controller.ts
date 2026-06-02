import {
  Controller, Get, Param, Query, NotFoundException,
  ParseIntPipe, DefaultValuePipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { CommunityAuth } from '@dissipate/common/decorators/community-auth.decorator';
import { AccountsRepository } from './accounts.repository';

/**
 * Account data exposes pseudonymized identifiers, scoring metadata, and
 * relationships — anonymous enumeration would let scrapers reconstruct the
 * audit corpus. Restrict to authenticated users (community, analyst,
 * guardian, staff). JwtAuthGuard + RolesGuard run as APP_GUARD globally,
 * so @CommunityAuth() is sufficient.
 */
@CommunityAuth()
@ApiTags('Accounts')
@Controller({ path: 'accounts', version: '1' })
export class AccountsController {
  constructor(private readonly repo: AccountsRepository) {}

  @Get()
  @ApiOperation({ summary: 'List accounts with pagination and filtering' })
  findAll(
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(25), ParseIntPipe) limit: number,
    @Query('sort') sort?: string,
    @Query('order') order?: string,
    @Query('min_score') minScore?: string,
    @Query('min_coordination_score') minCoordinationScore?: string,
    @Query('platform') platform?: string,
    @Query('q') search?: string,
  ) {
    return this.repo.findAll({
      page,
      limit,
      sort: sort as any,
      order: order as any,
      ...(minScore !== undefined ? { min_score: parseFloat(minScore) } : {}),
      ...(minCoordinationScore !== undefined ? { min_coordination_score: parseFloat(minCoordinationScore) } : {}),
      ...(platform !== undefined ? { platform } : {}),
      ...(search !== undefined ? { search } : {}),
    });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get account by ID' })
  async findById(@Param('id') id: string) {
    const account = await this.repo.findById(id);
    if (!account) throw new NotFoundException(`Account ${id} not found`);
    return account;
  }

  @Get(':id/observations')
  getObservations(
    @Param('id') id: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(25), ParseIntPipe) limit: number,
  ) {
    return this.repo.getObservations(id, { page, limit });
  }

  @Get(':id/edges')
  getEdges(@Param('id') id: string) {
    return this.repo.getEdges(id);
  }

  @Get(':id/score-history')
  getScoreHistory(@Param('id') id: string) {
    return this.repo.getScoreHistory(id);
  }

  @Get(':id/campaigns')
  getCampaigns(@Param('id') id: string) {
    return this.repo.findCampaignsForAccount(id);
  }

  @Get(':id/entities')
  getEntities(@Param('id') id: string) {
    return this.repo.getEntities(id);
  }
}
