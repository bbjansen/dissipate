import { Injectable } from '@nestjs/common';
import { eq, desc } from 'drizzle-orm';
import { BaseRepository } from '../../../../../../../libs/common/database/base.repository';
import { campaignAuditLog } from '../../../../../../../infrastructure/database/schema/campaign-audit-log.schema';

type AuditEntry = typeof campaignAuditLog.$inferSelect;

export type AuditAction =
  | 'detected'
  | 'opened'
  | 'confirmed'
  | 'disputed'
  | 'retracted'
  | 'archived'
  | 'note_added'
  | 'escalated';

export interface LogActionParams {
  campaign_id: string;
  action: AuditAction;
  actor_id?: string;
  actor_role?: string;
  details?: Record<string, unknown>;
}

@Injectable()
export class CampaignAuditRepository extends BaseRepository {
  protected readonly cachePrefix = 'campaign-audit';

  async logAction(params: LogActionParams): Promise<AuditEntry> {
    const [entry] = await this.db
      .insert(campaignAuditLog)
      .values({
        campaign_id: params.campaign_id,
        action: params.action,
        actor_id: params.actor_id ?? null,
        actor_role: params.actor_role ?? null,
        details: params.details ?? null,
      })
      .returning();

    await this.invalidate(`log:${params.campaign_id}`);
    return entry!;
  }

  async getAuditLog(campaignId: string): Promise<AuditEntry[]> {
    return this.cached<AuditEntry[]>(`log:${campaignId}`, 15_000, async () => {
      return this.db
        .select()
        .from(campaignAuditLog)
        .where(eq(campaignAuditLog.campaign_id, campaignId))
        .orderBy(desc(campaignAuditLog.created_at));
    });
  }
}
