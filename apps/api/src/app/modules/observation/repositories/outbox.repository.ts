import { Injectable, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';
import { BaseRepository } from '@dissipate/common/database/base.repository';
import { CacheService } from '@dissipate/common/cache/cache.service';
import { Outbox } from '@dissipate/infrastructure/database/entities/outbox.entity';

export type NewOutboxRow = Partial<Outbox>;

@Injectable()
export class OutboxRepository extends BaseRepository {
  protected readonly cachePrefix = 'outbox';

  constructor(
    @InjectRepository(Outbox) private readonly repo: Repository<Outbox>,
    @Optional() cache?: CacheService,
  ) {
    super(cache);
  }

  async insert(data: NewOutboxRow): Promise<void> {
    await this.repo.insert(data as QueryDeepPartialEntity<Outbox>);
  }
}
