import {
  Controller,
  Delete,
  Body,
  UseGuards,
  Req,
  HttpCode,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiTags, ApiSecurity, ApiOperation } from '@nestjs/swagger';
import { ApiKeyGuard } from '../../collector-auth/guards/api-key.guard';
import { Public } from '@dissipate/common/decorators/public.decorator';
import { DeletionRequestDto } from '../dto/request/deletion-request.dto';
import { DeletionResultResponseDto } from '../dto/response/deletion-result.response.dto';
import { DeletionCascadeExecutor } from '../cascade/deletion-cascade.executor';
import { DeletionAuditRepository } from '../repositories/deletion-audit.repository';
import { DeletionPublisher } from '../publishers/deletion.publisher';

@Public()
@ApiTags('Collector Data')
@ApiSecurity('api-key')
@Controller('v1/collector')
@UseGuards(ApiKeyGuard)
export class DeletionController {
  constructor(
    private readonly cascade: DeletionCascadeExecutor,
    private readonly auditRepo: DeletionAuditRepository,
    private readonly publisher: DeletionPublisher
  ) {}

  @Delete('data')
  @HttpCode(202)
  @ApiOperation({ summary: 'Request deletion of collector data (GDPR)' })
  async delete(
    @Body() dto: DeletionRequestDto,
    @Req() req: any
  ): Promise<DeletionResultResponseDto> {
    const collector = req.collector;

    if (dto.confirm_collector_id !== collector.collector_id) {
      throw new UnauthorizedException(
        'confirm_collector_id does not match authenticated collector'
      );
    }

    const audit = await this.auditRepo.insert({
      collector_id: collector.collector_id,
      reason: dto.reason ?? null,
      immediate: dto.immediate ?? false,
    });

    const result = await this.cascade.execute(collector.collector_id, dto.immediate ?? false);

    const status = result.regulatory_hold
      ? 'queued'
      : dto.immediate
        ? 'hard_deleted'
        : 'soft_deleted';

    // Update audit record with final status and completion timestamp
    await this.auditRepo.updateStatus(audit.deletion_audit_id, status, new Date());

    await this.publisher.publish({
      deletion_audit_id: audit.deletion_audit_id,
      collector_id: collector.collector_id,
      requested_at: new Date().toISOString(),
      deleted_observation_ids: [],
      deleted_event_count: result.eventsTombstoned,
      affected_campaign_ids: result.affectedCampaignIds,
      deletion_reason: dto.reason ?? 'user_request',
      immediate: dto.immediate ?? false,
    });
    return {
      status,
      deletion_audit_id: audit.deletion_audit_id,
      observation_count: result.observationsSoftDeleted + result.observationsHardDeleted,
      ...(result.regulatory_hold
        ? { estimated_completion_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString() }
        : {}),
    };
  }
}
