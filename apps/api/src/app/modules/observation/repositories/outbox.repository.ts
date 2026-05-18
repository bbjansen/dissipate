import { Injectable, Optional } from '@nestjs/common';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { BaseRepository } from '../../../../../../../libs/common/database/base.repository';
import { CacheService } from '../../../../../../../libs/common/cache/cache.service';
import { outbox } from '../../../../../../../infrastructure/database/schema/outbox.schema';

export type NewOutboxRow = typeof outbox.$inferInsert;

@Injectable()
export class OutboxRepository extends BaseRepository {
  protected readonly cachePrefix = 'outbox';

  constructor(
    db: NodePgDatabase,
    @Optional() cache?: CacheService,
  ) {
    super(db, cache);
  }

  async insert(data: NewOutboxRow): Promise<void> {
    await this.db.insert(outbox).values(data);
  }
}
