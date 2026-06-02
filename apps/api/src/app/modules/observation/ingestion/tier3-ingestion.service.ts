import { Injectable, Logger, Inject } from '@nestjs/common';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { ObservationPublisher } from '../publishers/observation.publisher';
import { Tier3SignalDto } from '../dto/request/tier3-signal.dto';
import { Tier3IngestResultResponseDto } from '../dto/response/tier3-ingest-result.response.dto';
import { DRIZZLE_CONNECTION, EXCHANGE } from '../../../../../../../infrastructure/database/tokens';
import { events } from '../../../../../../../infrastructure/database/schema/events.schema';
import { outbox } from '../../../../../../../infrastructure/database/schema/outbox.schema';
import { createHash } from 'crypto';
import { EpsilonBudgetService } from '../budget/epsilon-budget.service';
import { EpsilonBudgetExhaustedException } from '../budget/epsilon-budget-exhausted.exception';
import { IngestionMetrics } from '../metrics/ingestion.metrics';

interface CollectorMeta {
  collector_id: string;
  tier: 'tier2' | 'tier3';
  trust_score: number;
}

// Tier 3-specific semantic validation (aggregate threshold + dp_epsilon)
interface Tier3ValidationResult { valid: boolean; rejection_code?: string; }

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

  constructor(
    @Inject(DRIZZLE_CONNECTION) private readonly db: NodePgDatabase,
    private readonly publisher: ObservationPublisher,
    private readonly epsilonBudget: EpsilonBudgetService,
    private readonly metrics: IngestionMetrics,
  ) {}

  async process(dto: Tier3SignalDto, collector: CollectorMeta): Promise<Tier3IngestResultResponseDto> {
    // Stage 4 semantic validation (Tier 3-specific rules)
    const validation = validateTier3(dto);
    if (!validation.valid) {
      return { status: 'rejected', event_id: null, rejection_code: validation.rejection_code ?? 'VALIDATION_ERROR' };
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
    const { eventId } = await this.db.transaction(async (tx) => {
      // 1. Insert event row
      const [eventRow] = await tx.insert(events).values({
        collector_id: collector.collector_id,
        platform: dto.platform,
        platform_post_id: contentHash, // use content hash as stable surrogate key
        event_type: 'tier3_aggregate',
        payload_hash: contentHash,
        payload_size: JSON.stringify(dto).length,
        deduplicated: false,
        raw_payload: dto as unknown as Record<string, unknown>,
      }).returning();

      // 2. Insert outbox row (dedup check not applicable to aggregate signals)
      await tx.insert(outbox).values({
        exchange: EXCHANGE.INGEST_RAW,
        routing_key: `${dto.platform}.tier3`,
        payload: {
          event_id: eventRow!.event_id,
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
        } as Record<string, unknown>,
      });

      return { eventId: eventRow!.event_id };
    });

    // 3. Publish to RabbitMQ AFTER transaction commits
    try {
      await this.publisher.publishToIngestRaw({
        event_id: eventId,
        collector_id: collector.collector_id,
        tier: 'tier3',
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
      this.logger.warn(`Broker unavailable after transaction commit for Tier 3 event ${eventId} — outbox will relay`);
    }

    return { status: 'accepted', event_id: eventId, rejection_code: null };
  }
}
