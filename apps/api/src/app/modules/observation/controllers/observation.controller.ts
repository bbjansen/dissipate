import { Controller, Post, Body, UseGuards, Req, HttpCode, Logger } from '@nestjs/common';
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
  async batch(@Body() dto: BatchObservationDto, @Req() req: any): Promise<BatchIngestResultResponseDto> {
    const collector = req.collector;
    const tier = (dto.tier === 2 || dto.tier === 3) ? dto.tier : 3;
    const results = await Promise.all(
      dto.observations.map((item, index) =>
        this.ingestion.processItem(item, collector, dto.extension_version, index, tier as 2 | 3),
      ),
    );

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
  async tier3Signal(@Body() dto: Tier3SignalDto, @Req() req: any): Promise<Tier3IngestResultResponseDto> {
    // Delegates to Tier3IngestionService which runs semantic validation (Stage 4),
    // writes event + outbox atomically (spec §9.1), then publishes to broker.
    return this.tier3Ingestion.process(dto, req.collector);
  }
}
