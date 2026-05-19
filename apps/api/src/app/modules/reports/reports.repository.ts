import { Injectable } from '@nestjs/common';
import { eq, desc, sql } from 'drizzle-orm';
import { BaseRepository } from '../../../../../../libs/common/database/base.repository';
import { PaginatedQuery, PaginatedResponse } from '../../../../../../libs/common/database/pagination.dto';
import {
  reportSchedules,
  generatedReports,
} from '../../../../../../infrastructure/database/schema/report-schedules.schema';

type ReportSchedule = typeof reportSchedules.$inferSelect;
type GeneratedReport = typeof generatedReports.$inferSelect;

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

  async createSchedule(data: CreateScheduleData): Promise<ReportSchedule> {
    const [row] = await this.db
      .insert(reportSchedules)
      .values({
        name: data.name,
        template: data.template,
        schedule: data.schedule,
        enabled: data.enabled ?? true,
        created_by: data.created_by ?? null,
        filters: data.filters ?? {},
      })
      .returning();

    return row!;
  }

  async updateSchedule(id: string, data: UpdateScheduleData): Promise<ReportSchedule | null> {
    const updates: Record<string, unknown> = { updated_at: new Date() };
    if (data.name !== undefined) updates.name = data.name;
    if (data.template !== undefined) updates.template = data.template;
    if (data.schedule !== undefined) updates.schedule = data.schedule;
    if (data.enabled !== undefined) updates.enabled = data.enabled;
    if (data.filters !== undefined) updates.filters = data.filters;

    const [row] = await this.db
      .update(reportSchedules)
      .set(updates)
      .where(eq(reportSchedules.id, id))
      .returning();

    if (row) await this.invalidate(`schedule:${id}`);
    return row ?? null;
  }

  async deleteSchedule(id: string): Promise<boolean> {
    const [row] = await this.db
      .delete(reportSchedules)
      .where(eq(reportSchedules.id, id))
      .returning({ id: reportSchedules.id });

    if (row) await this.invalidate(`schedule:${id}`);
    return !!row;
  }

  async findAllSchedules(userId?: string): Promise<ReportSchedule[]> {
    let query = this.db
      .select()
      .from(reportSchedules);

    if (userId) {
      query = query.where(eq(reportSchedules.created_by, userId)) as typeof query;
    }

    return query.orderBy(desc(reportSchedules.created_at));
  }

  async findScheduleById(id: string): Promise<ReportSchedule | null> {
    const [row] = await this.db
      .select()
      .from(reportSchedules)
      .where(eq(reportSchedules.id, id))
      .limit(1);

    return row ?? null;
  }

  async saveGeneratedReport(data: SaveGeneratedReportData): Promise<GeneratedReport> {
    const [row] = await this.db
      .insert(generatedReports)
      .values({
        schedule_id: data.schedule_id ?? null,
        template: data.template,
        title: data.title,
        html_content: data.html_content,
        metadata: data.metadata ?? {},
        generated_by: data.generated_by ?? 'system',
      })
      .returning();

    return row!;
  }

  async findGeneratedReports(pagination: PaginatedQuery): Promise<PaginatedResponse<Omit<GeneratedReport, 'html_content'>>> {
    const rows = await this.db
      .select({
        id: generatedReports.id,
        schedule_id: generatedReports.schedule_id,
        template: generatedReports.template,
        title: generatedReports.title,
        metadata: generatedReports.metadata,
        generated_by: generatedReports.generated_by,
        created_at: generatedReports.created_at,
      })
      .from(generatedReports)
      .orderBy(desc(generatedReports.created_at))
      .limit(pagination.limit)
      .offset(pagination.skip);

    const [countRow] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(generatedReports);

    return this.buildPaginatedResponse(rows, countRow?.count ?? 0, pagination);
  }

  async findReportById(id: string): Promise<GeneratedReport | null> {
    const [row] = await this.db
      .select()
      .from(generatedReports)
      .where(eq(generatedReports.id, id))
      .limit(1);

    return row ?? null;
  }
}
