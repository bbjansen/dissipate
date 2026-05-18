import { Injectable, Optional } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { BaseRepository } from '../../../../../../../libs/common/database/base.repository';
import { CacheService } from '../../../../../../../libs/common/cache/cache.service';
import { deletionAudits } from '../../../../../../../infrastructure/database/schema/deletion-audits.schema';

export type NewDeletionAudit = typeof deletionAudits.$inferInsert;
export type DeletionAudit = typeof deletionAudits.$inferSelect;

@Injectable()
export class DeletionAuditRepository extends BaseRepository {
  protected readonly cachePrefix = 'deletion-audit';

  constructor(
    db: NodePgDatabase,
    @Optional() cache?: CacheService,
  ) {
    super(db, cache);
  }

  async insert(data: NewDeletionAudit): Promise<DeletionAudit> {
    const [row] = await this.db.insert(deletionAudits).values(data).returning();
    return row!;
  }

  async updateStatus(deletionAuditId: string, status: string, completedAt?: Date): Promise<void> {
    // Use Drizzle's sql tagged template so parameter values are passed safely
    await this.db.execute(
      sql`UPDATE deletion_audits SET status = ${status}, completed_at = ${completedAt ?? null} WHERE deletion_audit_id = ${deletionAuditId}`,
    );
  }
}
