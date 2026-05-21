import {
  Controller,
  Post,
  Get,
  Body,
  Req,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { GraphRepository } from '../radar/graph.repository';
import { ShieldAuditRepository } from './shield-audit.repository';
import { BatchShieldAuditDto } from './dto/shield-audit.dto';
import type { AccountScoresResponse } from './dto/shield-audit.dto';
import { InteractionReportDto } from './dto/interaction-report.dto';

@ApiTags('Shield')
@ApiBearerAuth()
@Controller('v1/shield')
export class ShieldController {
  constructor(
    private readonly graphRepo: GraphRepository,
    private readonly auditRepo: ShieldAuditRepository,
  ) {}

  /**
   * POST /v1/shield/interactions
   * Report an interaction the extension user had with a flagged account.
   * Upserts into user_graph with relationship='interaction' and source='extension'.
   */
  @Post('interactions')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Report an interaction with a flagged account' })
  async reportInteraction(
    @Body() dto: InteractionReportDto,
    @Req() req: any,
  ): Promise<{ message: string }> {
    const userId = req.user.sub ?? req.user.id;
    await this.graphRepo.upsertInteraction(
      userId,
      dto.platform,
      dto.target_author_id_hash,
      dto.interaction_type,
      dto.observed_at,
    );
    return { message: 'Interaction recorded' };
  }

  /**
   * GET /v1/shield/account-scores?since=ISO8601&cursor=xxx
   * Pull enriched account scores since the given timestamp.
   * Requires JWT auth and tier 2+.
   */
  @Get('account-scores')
  @ApiOperation({ summary: 'Get enriched account scores since timestamp' })
  async getAccountScores(
    @Req() req: any,
  ): Promise<AccountScoresResponse> {
    const since = (req.query.since as string) ?? new Date(0).toISOString();
    const cursor = (req.query.cursor as string) ?? null;
    return this.auditRepo.getScoresSince(since, cursor);
  }

  /**
   * POST /v1/shield/audit
   * Batch upload pseudonymized audit events from the extension.
   * Requires JWT auth and tier 2+.
   */
  @Post('audit')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Submit batch of pseudonymized shield audit events' })
  async submitAuditEvents(
    @Body() dto: BatchShieldAuditDto,
    @Req() req: any,
  ): Promise<{ inserted: number }> {
    const userId = req.user.sub ?? req.user.id;
    const inserted = await this.auditRepo.insertAuditEvents(userId, dto.events);
    return { inserted };
  }
}
