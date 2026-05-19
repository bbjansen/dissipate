import { Injectable } from '@nestjs/common';
import { eq, and, gte, lte, desc, count, SQL } from 'drizzle-orm';
import { BaseRepository } from '../../../../../../libs/common/database/base.repository';
import { auditLog } from '../../../../../../infrastructure/database/schema/audit-log.schema';

type AuditEntry = typeof auditLog.$inferSelect;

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

  async log(params: LogEntryParams): Promise<AuditEntry> {
    const [entry] = await this.db
      .insert(auditLog)
      .values({
        actor_id: params.actor_id,
        actor_email: params.actor_email ?? null,
        actor_role: params.actor_role ?? 'system',
        action: params.action,
        resource_type: params.resource_type ?? null,
        resource_id: params.resource_id ?? null,
        details: params.details ?? {},
        ip_address: params.ip_address ?? null,
      })
      .returning();

    return entry!;
  }

  async findAll(params: FindAllParams) {
    const conditions: SQL[] = [];

    if (params.actor_id) {
      conditions.push(eq(auditLog.actor_id, params.actor_id));
    }
    if (params.action) {
      conditions.push(eq(auditLog.action, params.action));
    }
    if (params.resource_type) {
      conditions.push(eq(auditLog.resource_type, params.resource_type));
    }
    if (params.from) {
      conditions.push(gte(auditLog.created_at, new Date(params.from)));
    }
    if (params.to) {
      conditions.push(lte(auditLog.created_at, new Date(params.to)));
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined;
    const offset = (params.page - 1) * params.limit;

    const [items, totalResult] = await Promise.all([
      this.db
        .select()
        .from(auditLog)
        .where(where)
        .orderBy(desc(auditLog.created_at))
        .limit(params.limit)
        .offset(offset),
      this.db
        .select({ count: count() })
        .from(auditLog)
        .where(where),
    ]);

    const total = totalResult[0]?.count ?? 0;

    return this.buildPaginatedResponse(items, total, { page: params.page, limit: params.limit, skip: offset });
  }

  async findByResource(type: string, id: string): Promise<AuditEntry[]> {
    return this.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.resource_type, type), eq(auditLog.resource_id, id)))
      .orderBy(desc(auditLog.created_at));
  }
}
