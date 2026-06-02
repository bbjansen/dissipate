import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Request,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CommunityAuth } from '@dissipate/common/decorators/community-auth.decorator';
import { PaginatedQuery } from '@dissipate/common/database/pagination.dto';
import { ReportsRepository, CreateScheduleData, UpdateScheduleData } from './reports.repository';

@ApiTags('Reports')
@Controller({ path: 'reports', version: '1' })
export class ReportsController {
  constructor(private readonly repo: ReportsRepository) {}

  @CommunityAuth()
  @Get('schedules')
  listSchedules(@Request() req: any) {
    return this.repo.findAllSchedules(req.user.sub);
  }

  @CommunityAuth()
  @Post('schedules')
  createSchedule(@Body() body: CreateScheduleData, @Request() req: any) {
    return this.repo.createSchedule({ ...body, created_by: req.user.sub });
  }

  @CommunityAuth()
  @Put('schedules/:id')
  async updateSchedule(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateScheduleData,
  ) {
    const result = await this.repo.updateSchedule(id, body);
    if (!result) throw new NotFoundException(`Schedule ${id} not found`);
    return result;
  }

  @CommunityAuth()
  @Delete('schedules/:id')
  async deleteSchedule(@Param('id', ParseUUIDPipe) id: string) {
    const deleted = await this.repo.deleteSchedule(id);
    if (!deleted) throw new NotFoundException(`Schedule ${id} not found`);
    return { deleted: true };
  }

  /**
   * Generated reports may contain campaign summaries, named entities, and
   * indicators of compromise — restrict to authenticated users to prevent
   * anonymous exfiltration. JwtAuthGuard + RolesGuard run as APP_GUARD.
   */
  @CommunityAuth()
  @Get('generated')
  listGeneratedReports(@Query() query: PaginatedQuery) {
    return this.repo.findGeneratedReports(query);
  }

  @CommunityAuth()
  @Get('generated/:id')
  async getGeneratedReport(@Param('id', ParseUUIDPipe) id: string) {
    const report = await this.repo.findReportById(id);
    if (!report) throw new NotFoundException(`Report ${id} not found`);
    return report;
  }
}
