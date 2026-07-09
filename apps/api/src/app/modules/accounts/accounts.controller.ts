import {
  Controller,
  Get,
  Param,
  Query,
  NotFoundException,
  ParseIntPipe,
  DefaultValuePipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Public } from '@dissipate/common/decorators/public.decorator';
import { AccountsListReadModel } from './accounts-list.read-model';
import { AccountThreatReadModel } from './account-threat.read-model';

/**
 * Account read endpoints are part of the public free dashboard. Personal
 * features (X-connected account context, extension tier scans) are gated
 * elsewhere. JwtAuthGuard + RolesGuard run as APP_GUARD globally, so
 * @Public() opts every read endpoint out of the auth check.
 */
@Public()
@ApiTags('Accounts')
@Controller({ path: 'accounts', version: '1' })
export class AccountsController {
  constructor(
    private readonly repo: AccountsListReadModel,
    private readonly threatRepo: AccountThreatReadModel
  ) {}

  // eslint-disable-next-line max-params -- HTTP query parameter surface; each @Query() decorator maps a distinct query-string key.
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
    @Query('q') search?: string
  ) {
    return this.repo.findAll({
      page,
      limit,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- DTO sort/order are validated downstream; controller forwards the raw query value.
      sort: sort as any,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- DTO sort/order are validated downstream; controller forwards the raw query value.
      order: order as any,
      ...(minScore !== undefined ? { min_score: parseFloat(minScore) } : {}),
      ...(minCoordinationScore !== undefined
        ? { min_coordination_score: parseFloat(minCoordinationScore) }
        : {}),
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

  @Get(':id/threat')
  @ApiOperation({
    summary: 'Derived, explainable account threat score (band + reasons)',
  })
  async getThreat(@Param('id') id: string) {
    const threat = await this.threatRepo.getThreat(id);
    if (!threat) throw new NotFoundException(`Account ${id} not found`);
    return threat;
  }

  @Get(':id/observations')
  getObservations(
    @Param('id') id: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(25), ParseIntPipe) limit: number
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
