import { Controller, Post, Body, UseGuards, Req, HttpCode, Logger } from '@nestjs/common';
import { ApiTags, ApiSecurity, ApiOperation } from '@nestjs/swagger';
import { randomUUID } from 'crypto';
import { ApiKeyGuard } from '../../collector-auth/guards/api-key.guard';
import { Public } from '../../../../../../../libs/common/decorators/public.decorator';
import { AuditService } from '../../audit/audit.service';
import { BatchObservationDto } from '../dto/request/batch-observation.dto';
import { Tier3SignalDto } from '../dto/request/tier3-signal.dto';
import { BatchIngestResultResponseDto } from '../dto/response/batch-ingest-result.response.dto';
import { Tier3IngestResultResponseDto } from '../dto/response/tier3-ingest-result.response.dto';
import { ObservationIngestion } from '../ingestion/observation.ingestion';
import { Tier3IngestionService } from '../ingestion/tier3-ingestion.service';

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
    private readonly auditService: AuditService,
  ) {}

  @Post('batch')
  @HttpCode(202)
  @ApiOperation({ summary: 'Ingest a batch of observations from a collector' })
  async batch(@Body() dto: BatchObservationDto, @Req() req: any): Promise<BatchIngestResultResponseDto> {
    const collector = req.collector;
    // Tier 1 is local-only; if it reaches the server, preserve the tier rather than silently escalating
    const tier = (dto.tier === 1 || dto.tier === 2 || dto.tier === 3) ? dto.tier : 3;

    // Process in chunks of 10 to bound concurrency (avoid unbounded Promise.all with large batches)
    const chunkSize = 10;
    const results: Awaited<ReturnType<typeof this.ingestion.processItem>>[] = [];
    for (let i = 0; i < dto.observations.length; i += chunkSize) {
      const chunk = dto.observations.slice(i, i + chunkSize);
      const chunkResults = await Promise.all(
        chunk.map((item, idx) =>
          this.ingestion.processItem(item, collector, dto.extension_version, i + idx, tier as 1 | 2 | 3),
        ),
      );
      results.push(...chunkResults);
    }

    const accepted = results.filter(r => r.status === 'accepted').length;
    const rejected = results.filter(r => r.status === 'rejected').length;
    const duplicates = results.filter(r => r.status === 'duplicate').length;

    this.auditService.log({
      actor_id: collector.collector_id,
      actor_role: 'collector',
      action: 'observation.batch_ingested',
      resource_type: 'observation',
      details: { count: results.length, accepted, rejected, duplicates, tier },
      ip_address: req.ip ?? null,
    }).catch((err: unknown) => this.logger.warn(`Audit log failed for batch ingest: ${err}`));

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
  async tier3Signal(@Body() dto: Tier3SignalDto, @Req() req: any): Promise<Tier3IngestResultResponseDto> {
    // Delegates to Tier3IngestionService which runs semantic validation (Stage 4),
    // writes event + outbox atomically (spec §9.1), then publishes to broker.
    return this.tier3Ingestion.process(dto, req.collector);
  }
}
