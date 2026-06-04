import { Injectable } from '@nestjs/common';
import { ObservationInputChecker } from './observation-input.checker.js';
import { ObservationPublishDispatcher } from './observation-publish.dispatcher.js';
import { TransactionalIngestWriter } from './transactional-ingest.writer.js';
import type { ObservationItemDto } from '../dto/request/observation-item.dto';
import type { ObservationResultDto } from '../dto/response/batch-ingest-result.response.dto';

interface CollectorMeta {
  collector_id: string;
  trust_score: number;
}

/**
 * Orchestrates ingestion of a single observation item. Delegates the
 * three concerns:
 *   - Input gates (validation + budget + dedup) → {@link ObservationInputChecker}
 *   - Transactional persistence (5 SQL writers)  → {@link TransactionalIngestWriter}
 *   - After-commit broker publish                → {@link ObservationPublishDispatcher}
 *
 * Per spec §3.3 the orchestrator stays inside the 3-business-dep cap by
 * delegating to the three facades; no SQL or HTTP I/O lives here.
 */
@Injectable()
export class ObservationIngestion {
  constructor(
    private readonly inputChecker: ObservationInputChecker,
    private readonly txWriter: TransactionalIngestWriter,
    private readonly dispatcher: ObservationPublishDispatcher
  ) {}

  // eslint-disable-next-line max-params -- public HTTP-ingest signature mirrors the controller boundary; out of D1 reshaping scope.
  async processItem(
    item: ObservationItemDto,
    collector: CollectorMeta,
    extensionVersion: string,
    index: number,
    tier: 2 | 3 = 3
  ): Promise<ObservationResultDto> {
    const check = await this.inputChecker.check(item, { collectorId: collector.collector_id });
    if (check.outcome === 'rejected') {
      return {
        index,
        status: 'rejected',
        observation_id: null,
        rejection_code: check.rejection_code,
      };
    }

    const receivedAt = new Date().toISOString();
    // Strip plaintext fields before storing in raw_payload (privacy invariant)
    const { text_excerpt, cc_citing, ...safePayload } = item;
    void text_excerpt;
    void cc_citing;

    const { eventId, observationId } = await this.txWriter.runInsideTx({
      item,
      collectorId: collector.collector_id,
      collectorTrustScore: collector.trust_score,
      receivedAt,
      contentHash: check.contentHash,
      isDuplicate: check.isDuplicate,
      safePayload,
      extensionVersion,
      tier,
    });

    await this.dispatcher.dispatch({
      item,
      eventId,
      observationId,
      collectorId: collector.collector_id,
      collectorTrustScore: collector.trust_score,
      extensionVersion,
      receivedAt,
      contentHash: check.contentHash,
      isDuplicate: check.isDuplicate,
      tier,
    });

    return {
      index,
      status: check.isDuplicate ? 'duplicate' : 'accepted',
      observation_id: observationId,
      rejection_code: null,
    };
  }
}
