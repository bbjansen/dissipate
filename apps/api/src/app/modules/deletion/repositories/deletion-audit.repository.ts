import { Injectable, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, Repository } from 'typeorm';
import type { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';
import { BaseRepository } from '@dissipate/common/database/base.repository';
import { CacheService } from '@dissipate/common/cache/cache.service';
import { DeletionAudit } from '@dissipate/infrastructure/database/entities/deletion-audit.entity';

export type NewDeletionAudit = Partial<DeletionAudit>;
export type { DeletionAudit };

@Injectable()
export class DeletionAuditRepository extends BaseRepository {
  protected readonly cachePrefix = 'deletion-audit';

  constructor(
    @InjectRepository(DeletionAudit) private readonly repo: Repository<DeletionAudit>,
    @Optional() cache?: CacheService,
  ) {
    super(cache);
  }

  async insert(data: NewDeletionAudit): Promise<DeletionAudit> {
    const entity = this.repo.create(data);
    return this.repo.save(entity);
  }

  async updateStatus(
    deletionAuditId: string,
    status: string,
    completedAt?: Date,
  ): Promise<void> {
    await this.repo.update(
      { deletion_audit_id: deletionAuditId } as FindOptionsWhere<DeletionAudit>,
      { status, completed_at: completedAt ?? null } as QueryDeepPartialEntity<DeletionAudit>,
    );
  }
}
