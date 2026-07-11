import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { ObservationPublisher } from '../publishers/observation.publisher';
import { Tier3SignalDto } from '../dto/request/tier3-signal.dto';
import { Tier3IngestResultResponseDto } from '../dto/response/tier3-ingest-result.response.dto';
import { EXCHANGE } from '@dissipate/persistence/database/tokens';
import { createHash } from 'crypto';
import { EpsilonBudgetService } from '../budget/epsilon-budget.service';
import { EpsilonBudgetExhaustedException } from '../budget/epsilon-budget-exhausted.exception';
import { IngestionMetrics } from '../metrics/ingestion.metrics';

// Only the fields process() actually consumes. (The prior `tier: 'tier2' |
// 'tier3'` field was never populated at runtime — the guard attaches a
// CollectorMetaDto whose tier is the trust level 'free'|'pro'|… — and was
// unused here, so it's dropped to keep this shape assignable from the DTO.)
interface CollectorMeta {
  collector_id: string;
  trust_score: number;
}

// Tier 3-specific semantic validation (aggregate threshold + dp_epsilon)
interface Tier3ValidationResult {
  valid: boolean;
  rejection_code?: string;
}

function validateTier3(dto: Tier3SignalDto): Tier3ValidationResult {
  // Stage 4 semantic: aggregate threshold k>=50 (also enforced by class-validator @Min(50))
  if (dto.post_count < 50) {
    return { valid: false, rejection_code: 'TIER3_POST_COUNT_BELOW_THRESHOLD' };
  }
  if (dto.author_count < 10) {
    return { valid: false, rejection_code: 'TIER3_AUTHOR_COUNT_BELOW_THRESHOLD' };
  }
  if (dto.dp_epsilon == null || dto.dp_epsilon < 0.1) {
    return { valid: false, rejection_code: 'DP_EPSILON_MISSING' };
  }
  const windowStart = new Date(dto.window_start).getTime();
  const windowEnd = new Date(dto.window_end).getTime();
  if (windowEnd <= windowStart) {
    return { valid: false, rejection_code: 'TIER3_WINDOW_INVALID' };
  }
  return { valid: true };
}

@Injectable()
export class Tier3IngestionService {
  private readonly logger = new Logger(Tier3IngestionService.name);

  // eslint-disable-next-line max-params -- 4 deps; DataSource is framework-provided (TypeORM exemption per NESTJS-STANDARDS §DI Rule 3). Tier 3 has no orchestration siblings to share a facade with; out of D1 reshaping scope.
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly publisher: ObservationPublisher,
    private readonly epsilonBudget: EpsilonBudgetService,
    private readonly metrics: IngestionMetrics
  ) {}

  async process(
    dto: Tier3SignalDto,
    collector: CollectorMeta
  ): Promise<Tier3IngestResultResponseDto> {
    // Stage 4 semantic validation (Tier 3-specific rules)
    const validation = validateTier3(dto);
    if (!validation.valid) {
      return {
        status: 'rejected',
        event_id: null,
        rejection_code: validation.rejection_code ?? 'VALIDATION_ERROR',
      };
    }

    // Finding #7: enforce per-collector daily epsilon budget. Tier 3 aggregate
    // signals also carry dp_epsilon and must be accounted for in composition.
    const spend = await this.epsilonBudget.spend(collector.collector_id, dto.dp_epsilon);
    if (!spend.allowed) {
      this.metrics.incObservationsRejected('budget_exhausted');
      throw new EpsilonBudgetExhaustedException({
        collectorId: collector.collector_id,
        epsilonRequested: dto.dp_epsilon,
        epsilonSpent: spend.epsilonSpentAfter,
        epsilonCap: spend.epsilonCap,
        retryAfterSeconds: spend.retryAfterSeconds,
      });
    }

    const receivedAt = new Date().toISOString();
    const contentHash = createHash('sha256')
      .update(`tier3:${dto.platform}:${dto.window_start}:${dto.window_end}`)
      .digest('hex');

    // Atomic write: event row + outbox row in one transaction (spec §9.1)
    const { eventId } = await this.ds.transaction(async (tx: EntityManager) => {
      // 1. Insert event row
      const eventRows: Array<{ event_id: string }> = await tx.query(
        `INSERT INTO events_log
           (collector_id, platform, platform_post_id, event_type, payload_hash, payload_size, deduplicated, raw_payload)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
         RETURNING event_id`,
        [
          collector.collector_id,
          dto.platform,
          contentHash,
          'tier3_aggregate',
          contentHash,
          JSON.stringify(dto).length,
          false,
          JSON.stringify(dto),
        ]
      );
      const eventRowId = eventRows[0]?.event_id;
      if (!eventRowId) {
        throw new Error('Failed to insert events_log row');
      }

      // 2. Insert outbox row (dedup check not applicable to aggregate signals)
      const outboxPayload = {
        event_id: eventRowId,
        collector_id: collector.collector_id,
        tier: 'tier3',
        platform: dto.platform,
        observation: {
          platform: dto.platform,
          window_start: dto.window_start,
          window_end: dto.window_end,
          post_count: dto.post_count,
          author_count: dto.author_count,
          dp_epsilon: dto.dp_epsilon,
        },
        received_at: receivedAt,
        extension_version: dto.extension_version,
        content_hash: contentHash,
        is_duplicate: false,
        collector_trust_score: collector.trust_score,
      };
      await tx.query(
        `INSERT INTO outbox (exchange, routing_key, payload)
         VALUES ($1, $2, $3::jsonb)`,
        [EXCHANGE.INGEST_RAW, `${dto.platform}.tier3`, JSON.stringify(outboxPayload)]
      );

      return { eventId: eventRowId };
    });

    // 3. Publish to RabbitMQ AFTER transaction commits
    try {
      await this.publisher.publishToIngestRaw({
        event_id: eventId,
        collector_id: collector.collector_id,
        tier: 'tier3',
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- platform enum is validated upstream by class-validator; cast preserves pre-split message contract.
        platform: dto.platform as any,
        observation: {
          platform: dto.platform,
          window_start: dto.window_start,
          window_end: dto.window_end,
          post_count: dto.post_count,
          author_count: dto.author_count,
          dp_epsilon: dto.dp_epsilon,
        },
        received_at: receivedAt,
        extension_version: dto.extension_version,
        content_hash: contentHash,
        is_duplicate: false,
        collector_trust_score: collector.trust_score,
      });
    } catch (err) {
      // Outbox row written inside transaction — OutboxPublisherJob will retry delivery
      this.logger.warn(
        `Broker unavailable after transaction commit for Tier 3 event ${eventId} — outbox will relay`
      );
      void err;
    }

    return { status: 'accepted', event_id: eventId, rejection_code: null };
  }
}
