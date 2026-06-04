import { Injectable, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull, MoreThanOrEqual } from 'typeorm';
import { BaseRepository } from '@dissipate/common/database/base.repository';
import { CacheService } from '@dissipate/common/cache/cache.service';
import {
  PaginatedResponse,
  parseOffsetPagination,
} from '@dissipate/common/database/pagination.dto';
import { Alert } from '@dissipate/infrastructure/database/entities/alert.entity';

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
