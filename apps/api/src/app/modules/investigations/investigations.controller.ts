import {
  Controller, Get, Post, Put, Delete,
  Param, Body, Request, NotFoundException,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { Public } from '../../../../../../libs/common/decorators/public.decorator';
import { CommunityAuth } from '../../../../../../libs/common/decorators/community-auth.decorator';
import { InvestigationsRepository } from './investigations.repository';

@ApiTags('Investigations')
@ApiBearerAuth()
@Controller({ path: 'investigations', version: '1' })
export class InvestigationsController {
  constructor(private readonly repo: InvestigationsRepository) {}

  @CommunityAuth()
  @Get()
  findAll(@Request() req: any) {
    return this.repo.findAll(req.user.sub);
  }

  @CommunityAuth()
  @Post()
  create(@Body() body: { name: string; description?: string; severity?: string; tags?: string[] }, @Request() req: any) {
    return this.repo.create(body, req.user.sub);
  }

  @CommunityAuth()
  @Get(':id')
  async findById(@Param('id') id: string, @Request() req: any) {
    const investigation = await this.repo.findById(id, req.user.sub);
    if (!investigation) throw new NotFoundException(`Investigation ${id} not found`);
    return investigation;
  }

  @CommunityAuth()
  @Put(':id')
  async update(
    @Param('id') id: string,
    @Body() body: { name?: string; description?: string; status?: string; severity?: string },
    @Request() req: any,
  ) {
    const investigation = await this.repo.update(id, body, req.user.sub);
    if (!investigation) throw new NotFoundException(`Investigation ${id} not found`);
    return investigation;
  }

  @CommunityAuth()
  @Delete(':id')
  delete(@Param('id') id: string, @Request() req: any) {
    return this.repo.delete(id, req.user.sub);
  }

  @CommunityAuth()
  @Post(':id/items')
  addItem(
    @Param('id') id: string,
    @Body() body: { item_type: string; item_id: string; label?: string; notes?: string },
    @Request() req: any,
  ) {
    return this.repo.addItem(id, body, req.user.sub);
  }

  @CommunityAuth()
  @Delete(':id/items/:itemId')
  removeItem(@Param('id') id: string, @Param('itemId') itemId: string, @Request() req: any) {
    return this.repo.removeItem(id, itemId, req.user.sub);
  }

  @CommunityAuth()
  @Put(':id/items/:itemId/pin')
  togglePin(@Param('id') id: string, @Param('itemId') itemId: string, @Request() req: any) {
    return this.repo.togglePin(id, itemId, req.user.sub);
  }

  @CommunityAuth()
  @Post(':id/notes')
  addNote(@Param('id') id: string, @Body() body: { content: string; author?: string }, @Request() req: any) {
    return this.repo.addNote(id, { content: body.content, author: req.user.sub });
  }

  @CommunityAuth()
  @Get(':id/timeline')
  getTimeline(@Param('id') id: string, @Request() req: any) {
    return this.repo.getTimeline(id, req.user.sub);
  }
}
