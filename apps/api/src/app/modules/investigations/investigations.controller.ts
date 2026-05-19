import {
  Controller, Get, Post, Put, Delete,
  Param, Body, NotFoundException,
} from '@nestjs/common';
import { Public } from '../../../../../../libs/common/decorators/public.decorator';
import { InvestigationsRepository } from './investigations.repository';

@Public()
@Controller({ path: 'investigations', version: '1' })
export class InvestigationsController {
  constructor(private readonly repo: InvestigationsRepository) {}

  @Get()
  findAll() {
    return this.repo.findAll();
  }

  @Post()
  create(@Body() body: { name: string; description?: string; severity?: string }) {
    return this.repo.create(body);
  }

  @Get(':id')
  async findById(@Param('id') id: string) {
    const investigation = await this.repo.findById(id);
    if (!investigation) throw new NotFoundException(`Investigation ${id} not found`);
    return investigation;
  }

  @Put(':id')
  async update(
    @Param('id') id: string,
    @Body() body: { name?: string; description?: string; status?: string; severity?: string },
  ) {
    const investigation = await this.repo.update(id, body);
    if (!investigation) throw new NotFoundException(`Investigation ${id} not found`);
    return investigation;
  }

  @Delete(':id')
  delete(@Param('id') id: string) {
    return this.repo.delete(id);
  }

  @Post(':id/items')
  addItem(
    @Param('id') id: string,
    @Body() body: { item_type: string; item_id: string; label?: string; notes?: string },
  ) {
    return this.repo.addItem(id, body);
  }

  @Delete(':id/items/:itemId')
  removeItem(@Param('id') id: string, @Param('itemId') itemId: string) {
    return this.repo.removeItem(id, itemId);
  }

  @Put(':id/items/:itemId/pin')
  togglePin(@Param('id') id: string, @Param('itemId') itemId: string) {
    return this.repo.togglePin(id, itemId);
  }

  @Post(':id/notes')
  addNote(@Param('id') id: string, @Body() body: { content: string; author?: string }) {
    return this.repo.addNote(id, body);
  }

  @Get(':id/timeline')
  getTimeline(@Param('id') id: string) {
    return this.repo.getTimeline(id);
  }
}
