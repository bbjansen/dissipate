import {
  Controller, Get, Post, Put, Delete,
  Param, Body, NotFoundException,
} from '@nestjs/common';
import { Public } from '../../../../../../libs/common/decorators/public.decorator';
import { CommunityAuth } from '../../../../../../libs/common/decorators/community-auth.decorator';
import { InvestigationsRepository } from './investigations.repository';

@Controller({ path: 'investigations', version: '1' })
export class InvestigationsController {
  constructor(private readonly repo: InvestigationsRepository) {}

  @CommunityAuth()
  @Get()
  findAll() {
    return this.repo.findAll();
  }

  @CommunityAuth()
  @Post()
  create(@Body() body: { name: string; description?: string; severity?: string }) {
    return this.repo.create(body);
  }

  @CommunityAuth()
  @Get(':id')
  async findById(@Param('id') id: string) {
    const investigation = await this.repo.findById(id);
    if (!investigation) throw new NotFoundException(`Investigation ${id} not found`);
    return investigation;
  }

  @CommunityAuth()
  @Put(':id')
  async update(
    @Param('id') id: string,
    @Body() body: { name?: string; description?: string; status?: string; severity?: string },
  ) {
    const investigation = await this.repo.update(id, body);
    if (!investigation) throw new NotFoundException(`Investigation ${id} not found`);
    return investigation;
  }

  @CommunityAuth()
  @Delete(':id')
  delete(@Param('id') id: string) {
    return this.repo.delete(id);
  }

  @CommunityAuth()
  @Post(':id/items')
  addItem(
    @Param('id') id: string,
    @Body() body: { item_type: string; item_id: string; label?: string; notes?: string },
  ) {
    return this.repo.addItem(id, body);
  }

  @CommunityAuth()
  @Delete(':id/items/:itemId')
  removeItem(@Param('id') id: string, @Param('itemId') itemId: string) {
    return this.repo.removeItem(id, itemId);
  }

  @CommunityAuth()
  @Put(':id/items/:itemId/pin')
  togglePin(@Param('id') id: string, @Param('itemId') itemId: string) {
    return this.repo.togglePin(id, itemId);
  }

  @CommunityAuth()
  @Post(':id/notes')
  addNote(@Param('id') id: string, @Body() body: { content: string; author?: string }) {
    return this.repo.addNote(id, body);
  }

  @CommunityAuth()
  @Get(':id/timeline')
  getTimeline(@Param('id') id: string) {
    return this.repo.getTimeline(id);
  }
}
