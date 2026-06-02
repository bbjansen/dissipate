import { Injectable, Optional } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';
import { BaseRepository } from '@dissipate/common/database/base.repository';
import { CacheService } from '@dissipate/common/cache/cache.service';
import { PaginatedQuery, PaginatedResponse } from '@dissipate/common/database/pagination.dto';
import { ReportSchedule } from '@dissipate/infrastructure/database/entities/report-schedule.entity';
import { GeneratedReport } from '@dissipate/infrastructure/database/entities/generated-report.entity';

export interface CreateScheduleData {
  name: string;
  template: string;
  schedule: string;
  enabled?: boolean;
  created_by?: string;
  filters?: Record<string, unknown>;
}

export interface UpdateScheduleData {
  name?: string;
  template?: string;
  schedule?: string;
  enabled?: boolean;
  filters?: Record<string, unknown>;
}

export interface SaveGeneratedReportData {
  schedule_id?: string;
  template: string;
  title: string;
  html_content: string;
  metadata?: Record<string, unknown>;
  generated_by?: string;
}

@Injectable()
export class ReportsRepository extends BaseRepository {
  protected readonly cachePrefix = 'reports';

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @Optional() cache?: CacheService,
  ) {
    super(cache);
  }

  async createSchedule(data: CreateScheduleData): Promise<ReportSchedule> {
    const repo = this.ds.getRepository(ReportSchedule);
    const entity = repo.create({
      name: data.name,
      template: data.template,
      schedule: data.schedule,
      enabled: data.enabled ?? true,
      created_by: data.created_by ?? null,
      filters: data.filters ?? {},
    } as unknown as Partial<ReportSchedule>);
    return repo.save(entity);
  }

  async updateSchedule(id: string, data: UpdateScheduleData): Promise<ReportSchedule | null> {
    const repo = this.ds.getRepository(ReportSchedule);
    const updates: Record<string, unknown> = { updated_at: new Date() };
    if (data.name !== undefined) updates['name'] = data.name;
    if (data.template !== undefined) updates['template'] = data.template;
    if (data.schedule !== undefined) updates['schedule'] = data.schedule;
    if (data.enabled !== undefined) updates['enabled'] = data.enabled;
    if (data.filters !== undefined) updates['filters'] = data.filters;

    const result = await repo.update({ id }, updates as QueryDeepPartialEntity<ReportSchedule>);
    if (!result.affected) return null;

    const row = await repo.findOne({ where: { id } });
    if (row) await this.invalidate(`schedule:${id}`);
    return row;
  }

  async deleteSchedule(id: string): Promise<boolean> {
    const result = await this.ds.getRepository(ReportSchedule).delete({ id });
    if (result.affected) await this.invalidate(`schedule:${id}`);
    return !!result.affected;
  }

  async findAllSchedules(userId?: string): Promise<ReportSchedule[]> {
    const repo = this.ds.getRepository(ReportSchedule);
    const where = userId ? { created_by: userId } : {};
    return repo.find({
      where,
      order: { created_at: 'DESC' },
    });
  }

  async findScheduleById(id: string): Promise<ReportSchedule | null> {
    return this.ds.getRepository(ReportSchedule).findOne({ where: { id } });
  }

  async saveGeneratedReport(data: SaveGeneratedReportData): Promise<GeneratedReport> {
    const repo = this.ds.getRepository(GeneratedReport);
    const entity = repo.create({
      schedule_id: data.schedule_id ?? null,
      template: data.template,
      title: data.title,
      html_content: data.html_content,
      metadata: data.metadata ?? {},
      generated_by: data.generated_by ?? 'system',
    } as unknown as Partial<GeneratedReport>);
    return repo.save(entity);
  }

  async findGeneratedReports(
    pagination: PaginatedQuery,
  ): Promise<PaginatedResponse<Omit<GeneratedReport, 'html_content'>>> {
    const repo = this.ds.getRepository(GeneratedReport);

    const [rows, total] = await repo.findAndCount({
      select: ['id', 'schedule_id', 'template', 'title', 'metadata', 'generated_by', 'created_at'],
      order: { created_at: 'DESC' },
      take: pagination.limit,
      skip: pagination.skip,
    });

    return this.buildPaginatedResponse(rows, total, pagination);
  }

  async findReportById(id: string): Promise<GeneratedReport | null> {
    return this.ds.getRepository(GeneratedReport).findOne({ where: { id } });
  }
}
