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
import { JwtAccessPayload } from '@dissipate/domain/auth/jwt-payload.interface';
import { ReportsRepository, CreateScheduleData, UpdateScheduleData } from './reports.repository';
import { ReportGeneratorService } from './report-generator.service';
import { GenerateReportDto } from './dto/generate-report.dto';

/** Request after JwtAuthGuard populates `user` from the verified access token. */
interface AuthenticatedRequest {
  user: JwtAccessPayload;
}

@ApiTags('Reports')
@Controller({ path: 'reports', version: '1' })
export class ReportsController {
  constructor(
    private readonly repo: ReportsRepository,
    private readonly generator: ReportGeneratorService
  ) {}

  /**
   * Trigger server-side generation of one of the five aggregation report
   * types. Runs the real SQL aggregations, persists a `generated_reports`
   * row, and returns the new report's id + summary. The stored row is then
   * retrievable via GET /reports/generated and /reports/generated/:id.
   */
  @CommunityAuth()
  @Post('generate')
  generate(@Body() body: GenerateReportDto, @Request() req: AuthenticatedRequest) {
    return this.generator.generate(body.type, body.params ?? {}, req.user.sub);
  }

  @CommunityAuth()
  @Get('schedules')
  listSchedules(@Request() req: AuthenticatedRequest) {
    return this.repo.findAllSchedules(req.user.sub);
  }

  @CommunityAuth()
  @Post('schedules')
  createSchedule(@Body() body: CreateScheduleData, @Request() req: AuthenticatedRequest) {
    return this.repo.createSchedule({ ...body, created_by: req.user.sub });
  }

  @CommunityAuth()
  @Put('schedules/:id')
  async updateSchedule(@Param('id', ParseUUIDPipe) id: string, @Body() body: UpdateScheduleData) {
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
