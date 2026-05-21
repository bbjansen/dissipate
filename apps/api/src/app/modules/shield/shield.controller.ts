import {
  Controller,
  Post,
  Get,
  Body,
  Query,
  Req,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { RequiredTier } from '../../../../../../libs/common/decorators/required-tier.decorator';
import { GraphRepository } from '../radar/graph.repository';
import { ShieldAuditRepository } from './shield-audit.repository';
import { BatchShieldAuditDto, AccountScoreQueryDto } from './dto/shield-audit.dto';
import type { AccountScoreItem } from './dto/shield-audit.dto';
import type { CursorPaginatedResponse } from '../../../../../../libs/common/database/pagination.dto';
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
   * Requires JWT auth and hunter rank (trust_score >= 0.6).
   */
  @Get('account-scores')
  @RequiredTier('hunter')
  async getAccountScores(
    @Query() query: AccountScoreQueryDto,
  ): Promise<CursorPaginatedResponse<AccountScoreItem>> {
    const since = query.since ?? new Date(0).toISOString();
    const cursor = query.cursor ?? null;
    return this.auditRepo.getScoresSince(since, cursor);
  }

  /**
   * POST /v1/shield/audit
   * Batch upload pseudonymized audit events from the extension.
   * Requires JWT auth and hunter rank (trust_score >= 0.6).
   */
  @Post('audit')
  @RequiredTier('hunter')
  @HttpCode(HttpStatus.CREATED)
  async submitAuditEvents(
    @Body() dto: BatchShieldAuditDto,
    @Req() req: any,
  ): Promise<{ inserted: number }> {
    const userId = req.user.sub ?? req.user.id;
    const inserted = await this.auditRepo.insertAuditEvents(userId, dto.events);
    return { inserted };
  }
}
