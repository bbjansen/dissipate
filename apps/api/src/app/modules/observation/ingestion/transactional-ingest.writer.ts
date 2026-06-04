import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, type EntityManager } from 'typeorm';
import type { ObservationItemDto } from '../dto/request/observation-item.dto';
import { AccountUpserter } from './writers/account.upserter.js';
import { CollectorStatsUpdater } from './writers/collector-stats.updater.js';
import { EventLogWriter } from './writers/event-log.writer.js';
import { ObservationWriter } from './writers/observation.writer.js';
import { OutboxWriter, type OutboxRawPayload } from './writers/outbox.writer.js';

export interface IngestTxInput {
  item: ObservationItemDto;
  collectorId: string;
  collectorTrustScore: number;
  receivedAt: string;
  contentHash: string;
  isDuplicate: boolean;
  safePayload: object;
  extensionVersion: string;
  tier: 2 | 3;
}

export interface IngestTxOutput {
  eventId: string;
  observationId: string | null;
}

/**
 * Facade over the five SQL writers that participate in the per-item
 * ingest transaction. Runs everything inside `ds.transaction(...)` so
 * an exception at any step rolls back the entire row.
 *
 * Facade-exemption per NESTJS-STANDARDS-FULL §DI Rule 3 (delegates to
 * five injected writers; owns no business state of its own).
 */
@Injectable()
export class TransactionalIngestWriter {
  // eslint-disable-next-line max-params -- facade aggregating five writers; exempt per spec §3.3.
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly eventLogWriter: EventLogWriter,
    private readonly accountUpserter: AccountUpserter,
    private readonly observationWriter: ObservationWriter,
    private readonly collectorStatsUpdater: CollectorStatsUpdater,
    private readonly outboxWriter: OutboxWriter
  ) {}

  async runInsideTx(input: IngestTxInput): Promise<IngestTxOutput> {
    return this.ds.transaction(async (tx: EntityManager) => {
      const eventId = await this.eventLogWriter.write(tx, {
        collectorId: input.collectorId,
        item: input.item,
        safePayload: input.safePayload,
        contentHash: input.contentHash,
        isDuplicate: input.isDuplicate,
      });

      await this.accountUpserter.upsert(tx, input.item.platform_author_id, input.item.platform);

      const observationId = input.isDuplicate
        ? await this.handleDuplicate(tx, input)
        : await this.observationWriter.insertFirstSighting(tx, {
            item: input.item,
            collectorId: input.collectorId,
            receivedAt: input.receivedAt,
          });

      await this.collectorStatsUpdater.bump(tx, input.collectorId, input.isDuplicate);

      const outboxPayload: OutboxRawPayload = {
        event_id: eventId,
        collector_id: input.collectorId,
        tier: `tier${input.tier}`,
        platform: input.item.platform,
        observation: {
          platform_post_id: input.item.platform_post_id,
          platform_author_id: input.item.platform_author_id,
          platform: input.item.platform,
          observed_at: input.item.observed_at,
          obs_type: input.item.obs_type,
          dp_epsilon: input.item.dp_epsilon,
        },
        received_at: input.receivedAt,
        extension_version: input.extensionVersion,
        content_hash: input.contentHash,
        is_duplicate: input.isDuplicate,
        collector_trust_score: input.collectorTrustScore,
        trace_id: null,
      };
      await this.outboxWriter.write(tx, input.item.platform, input.tier, outboxPayload);

      return { eventId, observationId };
    });
  }

  private async handleDuplicate(tx: EntityManager, input: IngestTxInput): Promise<string | null> {
    await this.observationWriter.incrementDuplicate(
      tx,
      input.item.platform,
      input.item.platform_post_id
    );
    return null;
  }
}
