import { Injectable } from '@nestjs/common';
import { sql, eq, and, isNull, desc, gte } from 'drizzle-orm';
import { BaseRepository } from '../../../../../../libs/common/database/base.repository';
import { PaginatedResponse, parseOffsetPagination } from '../../../../../../libs/common/database/pagination.dto';
import { alerts } from '../../../../../../infrastructure/database/schema/alerts.schema';

type Alert = typeof alerts.$inferSelect;

export interface FindAllParams {
  page?: number;
  limit?: number;
  severity?: string;
  type?: string;
  since?: string;
}

@Injectable()
export class AlertsRepository extends BaseRepository {
  protected readonly cachePrefix = 'alerts';

  async findAll(params: FindAllParams): Promise<PaginatedResponse<Alert>> {
    const { page, limit, offset } = parseOffsetPagination(params);

    const conditions = [isNull(alerts.dismissed_at)];
    if (params.severity) conditions.push(eq(alerts.severity, params.severity));
    if (params.type) conditions.push(eq(alerts.type, params.type));
    if (params.since) conditions.push(gte(alerts.created_at, new Date(params.since)));

    const where = conditions.length === 1 ? conditions[0] : and(...conditions);

    const data = await this.db
      .select()
      .from(alerts)
      .where(where)
      .orderBy(desc(alerts.created_at))
      .limit(limit)
      .offset(offset);

    const [countRow] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(alerts)
      .where(where);

    return new PaginatedResponse(data, countRow?.count ?? 0, page, limit);
  }

  async acknowledge(alertId: string, userId: string): Promise<Alert | null> {
    const [row] = await this.db
      .update(alerts)
      .set({
        acknowledged_at: new Date(),
        acknowledged_by: userId,
      })
      .where(eq(alerts.alert_id, alertId))
      .returning();
    return row ?? null;
  }

  async dismiss(alertId: string, userId: string): Promise<Alert | null> {
    const [row] = await this.db
      .update(alerts)
      .set({
        dismissed_at: new Date(),
        dismissed_by: userId,
      })
      .where(eq(alerts.alert_id, alertId))
      .returning();
    return row ?? null;
  }
}
