import { Injectable, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull, MoreThanOrEqual } from 'typeorm';
import { BaseRepository } from '@dissipate/common/database/base.repository';
import { CacheService } from '@dissipate/common/cache/cache.service';
import {
  PaginatedResponse,
  parseOffsetPagination,
} from '@dissipate/common/database/pagination.dto';
import { Alert } from '@dissipate/persistence/database/entities/alert.entity';

export interface FindAllParams {
  page?: number;
  limit?: number;
  severity?: string;
  type?: string;
  since?: string;
}

export interface SeverityCounts {
  critical: number;
  high: number;
  medium: number;
  low: number;
  info: number;
}

export interface AlertStatsResponse {
  window_hours: number;
  by_severity: SeverityCounts;
  by_severity_previous: SeverityCounts;
  timeline: Array<{ hour: string } & SeverityCounts>;
  response: {
    acknowledged_count: number;
    total_count: number;
    avg_ack_minutes: number | null;
    by_hour: Array<{ hour: string; avg_minutes: number | null; count: number }>;
  };
  by_geo: Array<{ region: string; count: number }>;
}

const EMPTY_SEVERITY_COUNTS = (): SeverityCounts => ({
  critical: 0,
  high: 0,
  medium: 0,
  low: 0,
  info: 0,
});

const KNOWN_SEVERITIES: ReadonlyArray<keyof SeverityCounts> = [
  'critical',
  'high',
  'medium',
  'low',
  'info',
];

function isSeverity(value: string): value is keyof SeverityCounts {
  return (KNOWN_SEVERITIES as ReadonlyArray<string>).includes(value);
}

@Injectable()
export class AlertsRepository extends BaseRepository {
  protected readonly cachePrefix = 'alerts';

  constructor(
    @InjectRepository(Alert) private readonly repo: Repository<Alert>,
    @Optional() cache?: CacheService
  ) {
    super(cache);
  }

  async findAll(params: FindAllParams): Promise<PaginatedResponse<Alert>> {
    const { page, limit, offset } = parseOffsetPagination(params);

    const where: Record<string, unknown> = { dismissed_at: IsNull() };
    if (params.severity) where.severity = params.severity;
    if (params.type) where.type = params.type;
    if (params.since) where.created_at = MoreThanOrEqual(new Date(params.since));

    const [data, total] = await this.repo.findAndCount({
      where,
      order: { created_at: 'DESC' },
      take: limit,
      skip: offset,
    });

    return new PaginatedResponse(data, total, page, limit);
  }

  /**
   * Server-side alert aggregates over the FULL (non-dismissed) set, so the
   * dashboard stat/timeline/response widgets count accurately instead of
   * fetching capped alert rows and summing client-side (the list endpoint
   * clamps `limit` to 100, silently undercounting once a window has >100
   * alerts). Windows are relative to `hours`: the current window is
   * `[now-hours, now]`, the previous window (for trend deltas) is
   * `[now-2*hours, now-hours]`.
   */
  async getStats(hours: number): Promise<AlertStatsResponse> {
    return this.cached(`stats:${hours}`, 15_000, async () => {
      const manager = this.repo.manager;

      const severityRows: Array<{ severity: string; current: number; previous: number }> =
        await manager.query(
          `SELECT severity,
              COUNT(*) FILTER (WHERE created_at >= now() - make_interval(hours => $1))::int AS current,
              COUNT(*) FILTER (
                WHERE created_at >= now() - make_interval(hours => $1 * 2)
                  AND created_at <  now() - make_interval(hours => $1)
              )::int AS previous
           FROM alerts
           WHERE dismissed_at IS NULL
             AND created_at >= now() - make_interval(hours => $1 * 2)
           GROUP BY severity`,
          [hours]
        );

      const by_severity = EMPTY_SEVERITY_COUNTS();
      const by_severity_previous = EMPTY_SEVERITY_COUNTS();
      for (const row of severityRows) {
        if (isSeverity(row.severity)) {
          by_severity[row.severity] = row.current;
          by_severity_previous[row.severity] = row.previous;
        }
      }

      const timelineRows: Array<{ hour: string; severity: string; count: number }> =
        await manager.query(
          `SELECT date_trunc('hour', created_at) AS hour, severity, COUNT(*)::int AS count
           FROM alerts
           WHERE dismissed_at IS NULL
             AND created_at >= now() - make_interval(hours => $1)
           GROUP BY hour, severity
           ORDER BY hour ASC`,
          [hours]
        );

      const timelineByHour = new Map<string, { hour: string } & SeverityCounts>();
      for (const row of timelineRows) {
        const hourKey = new Date(row.hour).toISOString();
        let bucket = timelineByHour.get(hourKey);
        if (!bucket) {
          bucket = { hour: hourKey, ...EMPTY_SEVERITY_COUNTS() };
          timelineByHour.set(hourKey, bucket);
        }
        if (isSeverity(row.severity)) bucket[row.severity] = row.count;
      }

      const [responseTotals]: Array<{
        acknowledged_count: number;
        total_count: number;
        avg_ack_minutes: number | null;
      }> = await manager.query(
        `SELECT
            COUNT(*) FILTER (WHERE acknowledged_at IS NOT NULL)::int AS acknowledged_count,
            COUNT(*)::int AS total_count,
            AVG(EXTRACT(EPOCH FROM (acknowledged_at - created_at)) / 60.0)
              FILTER (WHERE acknowledged_at IS NOT NULL) AS avg_ack_minutes
         FROM alerts
         WHERE dismissed_at IS NULL
           AND created_at >= now() - make_interval(hours => $1)`,
        [hours]
      );

      const responseHourRows: Array<{ hour: string; avg_minutes: number | null; count: number }> =
        await manager.query(
          `SELECT date_trunc('hour', created_at) AS hour,
              AVG(EXTRACT(EPOCH FROM (acknowledged_at - created_at)) / 60.0) AS avg_minutes,
              COUNT(*)::int AS count
           FROM alerts
           WHERE dismissed_at IS NULL
             AND acknowledged_at IS NOT NULL
             AND created_at >= now() - make_interval(hours => $1)
           GROUP BY hour
           ORDER BY hour ASC`,
          [hours]
        );

      // Explicit "[geo: Region]" markers embedded in alert bodies. The client
      // widget also has a fuzzy keyword fallback, but only the explicit markers
      // are reliably aggregatable in SQL over the full set.
      const geoRows: Array<{ region: string; count: number }> = await manager.query(
        `SELECT region, COUNT(*)::int AS count FROM (
            SELECT trim((regexp_matches(body, '\\[geo:\\s*([^\\]]+)\\]', 'g'))[1]) AS region
            FROM alerts
            WHERE dismissed_at IS NULL
              AND created_at >= now() - make_interval(hours => $1)
              AND body ~ '\\[geo:'
         ) sub
         WHERE region <> ''
         GROUP BY region
         ORDER BY count DESC
         LIMIT 20`,
        [hours]
      );

      return {
        window_hours: hours,
        by_severity,
        by_severity_previous,
        timeline: Array.from(timelineByHour.values()),
        response: {
          acknowledged_count: responseTotals?.acknowledged_count ?? 0,
          total_count: responseTotals?.total_count ?? 0,
          avg_ack_minutes:
            responseTotals?.avg_ack_minutes != null ? Number(responseTotals.avg_ack_minutes) : null,
          by_hour: responseHourRows.map((r) => ({
            hour: new Date(r.hour).toISOString(),
            avg_minutes: r.avg_minutes != null ? Number(r.avg_minutes) : null,
            count: r.count,
          })),
        },
        by_geo: geoRows,
      };
    });
  }

  async acknowledge(alertId: string, userId: string): Promise<Alert | null> {
    await this.repo.update(
      { alert_id: alertId },
      {
        acknowledged_at: new Date(),
        acknowledged_by: userId,
      }
    );
    return this.repo.findOne({ where: { alert_id: alertId } });
  }

  async dismiss(alertId: string, userId: string): Promise<Alert | null> {
    await this.repo.update(
      { alert_id: alertId },
      {
        dismissed_at: new Date(),
        dismissed_by: userId,
      }
    );
    return this.repo.findOne({ where: { alert_id: alertId } });
  }
}
