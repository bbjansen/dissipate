import { Injectable, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, FindOptionsWhere, Between, MoreThanOrEqual, LessThanOrEqual } from 'typeorm';
import { BaseRepository } from '@dissipate/common/database/base.repository';
import { CacheService } from '@dissipate/common/cache/cache.service';
import { AuditLog } from '@dissipate/infrastructure/database/entities/audit-log.entity';

type AuditEntry = AuditLog;

export interface LogEntryParams {
  actor_id: string;
  actor_email?: string | null;
  actor_role?: string | null;
  action: string;
  resource_type?: string | null;
  resource_id?: string | null;
  details?: Record<string, unknown>;
  ip_address?: string | null;
}

export interface FindAllParams {
  page: number;
  limit: number;
  actor_id?: string | undefined;
  action?: string | undefined;
  resource_type?: string | undefined;
  from?: string | undefined;
  to?: string | undefined;
}

@Injectable()
export class AuditRepository extends BaseRepository {
  protected readonly cachePrefix = 'audit';

  constructor(
    @InjectRepository(AuditLog) private readonly repo: Repository<AuditLog>,
    @Optional() cache?: CacheService,
  ) {
    super(cache);
  }

  async log(params: LogEntryParams): Promise<AuditEntry> {
    const entity = this.repo.create({
      actor_id: params.actor_id,
      actor_email: params.actor_email ?? null,
      actor_role: params.actor_role ?? 'system',
      action: params.action,
      resource_type: params.resource_type ?? null,
      resource_id: params.resource_id ?? null,
      details: params.details ?? {},
      ip_address: params.ip_address ?? null,
    });
    return this.repo.save(entity);
  }

  async findAll(params: FindAllParams) {
    const where: FindOptionsWhere<AuditLog> = {};
    if (params.actor_id) where.actor_id = params.actor_id;
    if (params.action) where.action = params.action;
    if (params.resource_type) where.resource_type = params.resource_type;
    if (params.from && params.to) {
      where.created_at = Between(new Date(params.from), new Date(params.to));
    } else if (params.from) {
      where.created_at = MoreThanOrEqual(new Date(params.from));
    } else if (params.to) {
      where.created_at = LessThanOrEqual(new Date(params.to));
    }

    const offset = (params.page - 1) * params.limit;

    const [items, total] = await this.repo.findAndCount({
      where,
      order: { created_at: 'DESC' },
      take: params.limit,
      skip: offset,
    });

    return this.buildPaginatedResponse(items, total, {
      page: params.page,
      limit: params.limit,
      skip: offset,
    });
  }

  async findByResource(type: string, id: string): Promise<AuditEntry[]> {
    return this.repo.find({
      where: { resource_type: type, resource_id: id },
      order: { created_at: 'DESC' },
    });
  }
}
