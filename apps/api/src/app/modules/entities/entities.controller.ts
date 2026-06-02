import {
  Controller, Get, Param, Query, NotFoundException,
  ParseIntPipe, ParseUUIDPipe, DefaultValuePipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { CommunityAuth } from '@dissipate/common/decorators/community-auth.decorator';
import { EntitiesRepository } from './entities.repository';

/**
 * Extracted entities reveal narrative graphs and account associations —
 * anonymous queries would enable bulk scraping. Require authentication.
 * JwtAuthGuard + RolesGuard run as APP_GUARD globally.
 */
@CommunityAuth()
@ApiTags('Entities')
@Controller({ path: 'entities', version: '1' })
export class EntitiesController {
  constructor(private readonly repo: EntitiesRepository) {}

  @Get()
  @ApiOperation({ summary: 'List extracted entities with pagination' })
  findAll(
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(25), ParseIntPipe) limit: number,
    @Query('sort') sort?: string,
    @Query('order') order?: string,
    @Query('type') type?: string,
  ) {
    return this.repo.findAll({
      page,
      limit,
      sort: sort as any,
      order: order as any,
      ...(type !== undefined ? { type } : {}),
    });
  }

  @Get('graph')
  getGraph(
    @Query('type') type?: string,
    @Query('min_mentions', new DefaultValuePipe(2), ParseIntPipe) minMentions?: number,
    @Query('limit', new DefaultValuePipe(200), ParseIntPipe) limit?: number,
  ) {
    return this.repo.getGraph(minMentions ?? 2, limit ?? 200, type);
  }

  @Get(':id')
  async findById(@Param('id', ParseUUIDPipe) id: string) {
    const entity = await this.repo.findById(id);
    if (!entity) throw new NotFoundException(`Entity ${id} not found`);
    return entity;
  }

  @Get(':id/co-occurrences')
  getCoOccurrences(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
  ) {
    return this.repo.findCoOccurrences(id, limit);
  }

  @Get(':id/accounts')
  getMentioningAccounts(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
  ) {
    return this.repo.findMentioningAccounts(id, limit);
  }

  @Get(':id/observations')
  getObservations(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('limit', new DefaultValuePipe(500), ParseIntPipe) limit: number,
  ) {
    return this.repo.findObservations(id, limit);
  }
}
