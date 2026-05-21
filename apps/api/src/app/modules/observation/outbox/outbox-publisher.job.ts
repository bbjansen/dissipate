import { Injectable, Inject, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { RabbitmqService } from '../../../../../../../libs/common/rabbitmq/rabbitmq.service';
import { DRIZZLE_CONNECTION } from '../../../../../../../infrastructure/database/tokens';
import { outbox } from '../../../../../../../infrastructure/database/schema/outbox.schema';

const MAX_ATTEMPTS = 5;
const BATCH_SIZE = 50;
const PRUNE_RETENTION_HOURS = 72;

@Injectable()
export class OutboxPublisherJob {
  private readonly logger = new Logger(OutboxPublisherJob.name);

  constructor(
    @Inject(DRIZZLE_CONNECTION) private readonly db: NodePgDatabase,
    private readonly rabbitmq: RabbitmqService,
  ) {}

  @Cron('*/5 * * * * *')
  async run(): Promise<void> {
    let rows: (typeof outbox.$inferSelect)[];

    do {
      rows = await this.db
        .select()
        .from(outbox)
        .where(sql`${outbox.published_at} IS NULL AND ${outbox.attempts} < ${MAX_ATTEMPTS}`)
        .limit(BATCH_SIZE);

      for (const row of rows) {
        try {
          await this.rabbitmq.publishToExchange(row.exchange, row.routing_key, row.payload);
          await this.db
            .update(outbox)
            .set({ published_at: sql`now()` })
            .where(sql`${outbox.outbox_id} = ${row.outbox_id}`);
        } catch (err) {
          this.logger.warn(`Outbox publish failed for ${row.outbox_id} (attempt ${row.attempts + 1})`);
          await this.db
            .update(outbox)
            .set({
              attempts:   sql`${outbox.attempts} + 1`,
              last_error: (err as Error).message,
            })
            .where(sql`${outbox.outbox_id} = ${row.outbox_id}`);
        }
      }
    } while (rows.length === BATCH_SIZE);
  }

  @Cron('0 */15 * * * *')
  async prune(): Promise<void> {
    const result = await this.db
      .delete(outbox)
      .where(
        sql`${outbox.published_at} IS NOT NULL AND ${outbox.published_at} < now() - interval '${sql.raw(String(PRUNE_RETENTION_HOURS))} hours'`,
      );

    const count = (result as unknown as { rowCount: number }).rowCount ?? 0;
    if (count > 0) {
      this.logger.log(`Pruned ${count} published outbox entries older than ${PRUNE_RETENTION_HOURS}h`);
    }
  }
}
