import { Controller, Post, Body, UseGuards, Req, Res, HttpCode, Logger } from '@nestjs/common';
import { ApiTags, ApiSecurity, ApiOperation } from '@nestjs/swagger';
import type { FastifyReply } from 'fastify';
import { randomUUID } from 'crypto';
import { ApiKeyGuard } from '../../collector-auth/guards/api-key.guard';
import { Public } from '@dissipate/common/decorators/public.decorator';
import { AuditService } from '../../audit/audit.service';
import { BatchObservationDto } from '../dto/request/batch-observation.dto';
import { Tier3SignalDto } from '../dto/request/tier3-signal.dto';
import { BatchIngestResultResponseDto } from '../dto/response/batch-ingest-result.response.dto';
import { Tier3IngestResultResponseDto } from '../dto/response/tier3-ingest-result.response.dto';
import { ObservationIngestion } from '../ingestion/observation.ingestion';
import { Tier3IngestionService } from '../ingestion/tier3-ingestion.service';
import { EpsilonBudgetExhaustedException } from '../budget/epsilon-budget-exhausted.exception';

@ApiTags('Observations')
@ApiSecurity('api-key')
@Public()
@Controller('v1/observations')
@UseGuards(ApiKeyGuard)
export class ObservationController {
  private readonly logger = new Logger(ObservationController.name);

  constructor(
    private readonly ingestion: ObservationIngestion,
    private readonly tier3Ingestion: Tier3IngestionService,
    private readonly auditService: AuditService
  ) {}

  @Post('batch')
  @HttpCode(202)
  @ApiOperation({ summary: 'Ingest a batch of observations from a collector' })
  async batch(
    @Body() dto: BatchObservationDto,
    @Req() req: any,
    @Res({ passthrough: true }) res: FastifyReply
  ): Promise<BatchIngestResultResponseDto> {
    const collector = req.collector;
    // Tier 1 is local-only and should never reach the server; default to 3 if invalid
    const tier: 2 | 3 = dto.tier === 2 ? 2 : 3;

    // Process in chunks of 10 to bound concurrency (avoid unbounded Promise.all with large batches).
    // Use Promise.allSettled so a budget-exhausted exception from one item doesn't reject the
    // whole batch promise. We surface the first budget exhaustion as the response status
    // (429 + Retry-After) because the budget is a global daily ceiling — subsequent items in
    // the same batch cannot succeed either.
    const chunkSize = 10;
    const settled: PromiseSettledResult<Awaited<ReturnType<typeof this.ingestion.processItem>>>[] =
      [];
    for (let i = 0; i < dto.observations.length; i += chunkSize) {
      const chunk = dto.observations.slice(i, i + chunkSize);
      const chunkResults = await Promise.allSettled(
        chunk.map((item, idx) =>
          this.ingestion.processItem(item, collector, dto.extension_version, i + idx, tier)
        )
      );
      settled.push(...chunkResults);
    }

    const budgetExhausted = settled.find(
      (s): s is PromiseRejectedResult =>
        s.status === 'rejected' && s.reason instanceof EpsilonBudgetExhaustedException
    );
    if (budgetExhausted) {
      // Re-throw the original exception so the GlobalExceptionFilter renders the problem+json
      // body, but first set Retry-After per RFC 7231.
      const exc = budgetExhausted.reason as EpsilonBudgetExhaustedException;
      res.header('Retry-After', String(exc.details.retryAfterSeconds));
      throw exc;
    }

    // Surface any non-budget rejection (programmer error, DB down, ...) so the
    // global exception filter can map it to a 5xx with a trace code.
    const fatal = settled.find((s): s is PromiseRejectedResult => s.status === 'rejected');
    if (fatal) throw fatal.reason;

    const results = settled.map((s) => (s as PromiseFulfilledResult<any>).value);

    const accepted = results.filter((r) => r.status === 'accepted').length;
    const rejected = results.filter((r) => r.status === 'rejected').length;
    const duplicates = results.filter((r) => r.status === 'duplicate').length;

    this.auditService
      .log({
        actor_id: collector.collector_id,
        actor_role: 'collector',
        action: 'observation.batch_ingested',
        resource_type: 'observation',
        details: { count: results.length, accepted, rejected, duplicates, tier },
        ip_address: req.ip ?? null,
      })
      .catch((err: unknown) => this.logger.warn(`Audit log failed for batch ingest: ${err}`));

    return {
      results,
      total: results.length,
      accepted,
      duplicates,
      rejected,
      processing_id: randomUUID(),
    };
  }

  @Post('tier3-signal')
  @HttpCode(202)
  @ApiOperation({ summary: 'Ingest a tier-3 high-fidelity signal' })
  async tier3Signal(
    @Body() dto: Tier3SignalDto,
    @Req() req: any,
    @Res({ passthrough: true }) res: FastifyReply
  ): Promise<Tier3IngestResultResponseDto> {
    // Delegates to Tier3IngestionService which runs semantic validation (Stage 4),
    // writes event + outbox atomically (spec §9.1), then publishes to broker.
    try {
      return await this.tier3Ingestion.process(dto, req.collector);
    } catch (err) {
      if (err instanceof EpsilonBudgetExhaustedException) {
        res.header('Retry-After', String(err.details.retryAfterSeconds));
      }
      throw err;
    }
  }
}
