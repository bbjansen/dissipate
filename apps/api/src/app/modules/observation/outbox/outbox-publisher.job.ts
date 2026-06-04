import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, Repository } from 'typeorm';
import { RabbitmqPublisher } from '@dissipate/common/rabbitmq/rabbitmq.publisher';
import { Outbox } from '@dissipate/persistence/database/entities/outbox.entity';

const MAX_ATTEMPTS = 5;
const BATCH_SIZE = 50;
const PRUNE_RETENTION_HOURS = 72;

@Injectable()
export class OutboxPublisherJob {
  private readonly logger = new Logger(OutboxPublisherJob.name);

  constructor(
    @InjectRepository(Outbox) private readonly outboxRepo: Repository<Outbox>,
    private readonly rabbitmq: RabbitmqPublisher
  ) {}

  @Cron('*/5 * * * * *')
  async run(): Promise<void> {
    let rows: Outbox[];

    do {
      rows = await this.outboxRepo
        .createQueryBuilder('o')
        .where('o.published_at IS NULL')
        .andWhere('o.attempts < :max', { max: MAX_ATTEMPTS })
        .limit(BATCH_SIZE)
        .getMany();

      for (const row of rows) {
        try {
          await this.rabbitmq.publishToExchange(row.exchange, row.routing_key, row.payload);
          await this.outboxRepo
            .createQueryBuilder()
            .update(Outbox)
            .set({ published_at: () => 'now()' })
            .where('outbox_id = :id', { id: row.outbox_id })
            .execute();
        } catch (err) {
          this.logger.warn(
            `Outbox publish failed for ${row.outbox_id} (attempt ${row.attempts + 1})`
          );
          await this.outboxRepo
            .createQueryBuilder()
            .update(Outbox)
            .set({
              attempts: () => 'attempts + 1',
              last_error: (err as Error).message,
            })
            .where('outbox_id = :id', { id: row.outbox_id })
            .execute();
        }
      }
    } while (rows.length === BATCH_SIZE);
  }

  @Cron('0 */15 * * * *')
  async prune(): Promise<void> {
    const cutoff = new Date(Date.now() - PRUNE_RETENTION_HOURS * 60 * 60 * 1000);
    // LessThan already excludes NULL published_at rows under postgres semantics,
    // so this safely prunes only rows that have actually been published.
    const result = await this.outboxRepo.delete({
      published_at: LessThan(cutoff),
    });

    const count = result.affected ?? 0;
    if (count > 0) {
      this.logger.log(
        `Pruned ${count} published outbox entries older than ${PRUNE_RETENTION_HOURS}h`
      );
    }
  }
}
