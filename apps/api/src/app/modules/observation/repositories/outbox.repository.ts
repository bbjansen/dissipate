import { Injectable, Inject } from '@nestjs/common';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DRIZZLE_CONNECTION } from '../../../../../../../infrastructure/database/tokens';
import { outbox } from '../../../../../../../infrastructure/database/schema/outbox.schema';

export type NewOutboxRow = typeof outbox.$inferInsert;

@Injectable()
export class OutboxRepository {
  constructor(@Inject(DRIZZLE_CONNECTION) private readonly db: NodePgDatabase) {}

  async insert(data: NewOutboxRow): Promise<void> {
    await this.db.insert(outbox).values(data);
  }
}
