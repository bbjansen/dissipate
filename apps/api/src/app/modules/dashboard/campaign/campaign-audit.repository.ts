import { Injectable, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BaseRepository } from '@dissipate/common/database/base.repository';
import { CacheService } from '@dissipate/common/cache/cache.service';
import { CampaignAuditLog } from '@dissipate/infrastructure/database/entities/campaign-audit-log.entity';

type AuditEntry = CampaignAuditLog;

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

  constructor(
    @InjectRepository(CampaignAuditLog)
    private readonly repo: Repository<CampaignAuditLog>,
    @Optional() cache?: CacheService,
  ) {
    super(cache);
  }

  async logAction(params: LogActionParams): Promise<AuditEntry> {
    const entity = this.repo.create({
      campaign_id: params.campaign_id,
      action: params.action,
      actor_id: params.actor_id ?? null,
      actor_role: params.actor_role ?? null,
      details: params.details ?? null,
    } as unknown as Partial<CampaignAuditLog>);
    const entry = await this.repo.save(entity);

    await this.invalidate(`log:${params.campaign_id}`);
    return entry;
  }

  async getAuditLog(campaignId: string): Promise<AuditEntry[]> {
    return this.cached<AuditEntry[]>(`log:${campaignId}`, 15_000, async () => {
      return this.repo.find({
        where: { campaign_id: campaignId },
        order: { created_at: 'DESC' },
      });
    });
  }
}
