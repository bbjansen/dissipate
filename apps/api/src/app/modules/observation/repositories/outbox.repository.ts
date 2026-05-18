import { Injectable } from '@nestjs/common';
import { BaseRepository } from '../../../../../../../libs/common/database/base.repository';
import { outbox } from '../../../../../../../infrastructure/database/schema/outbox.schema';

export type NewOutboxRow = typeof outbox.$inferInsert;

@Injectable()
export class OutboxRepository extends BaseRepository {
  protected readonly cachePrefix = 'outbox';

  async insert(data: NewOutboxRow): Promise<void> {
    await this.db.insert(outbox).values(data);
  }
}
