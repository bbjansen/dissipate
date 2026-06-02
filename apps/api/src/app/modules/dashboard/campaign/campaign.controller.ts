// apps/api/src/app/modules/dashboard/campaign/campaign.controller.ts
import { Body, Controller, Get, HttpCode, NotFoundException, Param, ParseUUIDPipe, Post, Query, Request } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { CommunityAuth } from '@dissipate/common/decorators/community-auth.decorator';
import { Roles } from '@dissipate/common/decorators/roles.decorator';
import { CampaignService } from './campaign.service';
import { CampaignListQueryDto } from './dto/campaign-list-query.dto';
import { CampaignConfirmDto } from './dto/campaign-confirm.dto';
import { CampaignDisputeDto } from './dto/campaign-dispute.dto';
import { CampaignRetractDto } from './dto/campaign-retract.dto';
import { AnalysisRecentQueryDto } from './dto/analysis-query.dto';
import { PermalinkService } from './permalink.service';
import { CampaignTimelineRepository } from './campaign-timeline.repository';
import { CampaignGraphRepository } from './campaign-graph.repository';
import { CampaignAnalysisRepository } from './campaign-analysis.repository';

/**
 * Campaign read endpoints surface detection results, timelines, graphs,
 * observations, and analysis content. Anonymous access would let
 * adversaries scrape our detection corpus and gauge how quickly we
 * surface their operations. Require authentication for all GETs;
 * mutation endpoints additionally require analyst/guardian/staff roles.
 * JwtAuthGuard + RolesGuard run as APP_GUARD globally.
 */
@ApiTags('Campaigns')
@Controller({ path: 'campaigns', version: '1' })
export class CampaignController {
  constructor(
    private readonly campaignService: CampaignService,
    private readonly permalinkService: PermalinkService,
    private readonly timelineRepo: CampaignTimelineRepository,
    private readonly graphRepo: CampaignGraphRepository,
    private readonly analysisRepo: CampaignAnalysisRepository,
  ) {}

  @CommunityAuth()
  @Get()
  @ApiOperation({ summary: 'List campaigns with pagination and filtering' })
  listCampaigns(@Query() query: CampaignListQueryDto) {
    return this.campaignService.listCampaigns(query);
  }

  // ── Analysis endpoints (before :id catch-all) ──────────────────────

  @CommunityAuth()
  @Get('analysis/recent')
  getRecentAnalyses(@Query() query: AnalysisRecentQueryDto) {
    return this.analysisRepo.findRecent(query.cursor, query.limit);
  }

  @CommunityAuth()
  @Get('analysis/:analysisId')
  async getAnalysisById(@Param('analysisId', ParseUUIDPipe) analysisId: string) {
    const analysis = await this.analysisRepo.findById(analysisId);
    if (!analysis) throw new NotFoundException(`Analysis ${analysisId} not found`);
    return analysis;
  }

  // Sub-path GETs before the catch-all :id param
  @CommunityAuth()
  @Get(':id/analysis')
  getCampaignAnalyses(@Param('id') id: string) {
    return this.analysisRepo.findByCampaignId(id);
  }

  // Audit logs disclose actor identity and timing of confirmations/disputes —
  // restrict to analysts and above.
  @Roles('analyst', 'guardian', 'staff')
  @Get(':id/audit')
  getAuditLog(@Param('id') id: string) {
    return this.campaignService.getAuditLog(id);
  }

  @CommunityAuth()
  @Get(':id/related')
  getRelatedCampaigns(@Param('id') id: string, @Query('limit') limit?: string) {
    const parsedLimit = Number(limit);
    return this.campaignService.getRelatedCampaigns(id, Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : 10);
  }

  @CommunityAuth()
  @Get(':id/timeline')
  getTimeline(@Param('id') id: string) {
    return this.timelineRepo.getTimeline(id);
  }

  @CommunityAuth()
  @Get(':id/graph')
  getGraph(@Param('id') id: string) {
    return this.graphRepo.getGraph(id);
  }

  @CommunityAuth()
  @Get(':id/observations')
  getObservations(@Param('id') id: string, @Query('limit') limit?: string) {
    const parsedLimit = Number(limit);
    return this.campaignService.getObservations(id, Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : 50);
  }

  @CommunityAuth()
  @Get(':id/permalink')
  getPermalink(@Param('id') id: string) {
    return this.permalinkService.getPermalink(id);
  }

  // Single campaign by ID — after sub-path routes
  @CommunityAuth()
  @Get(':id')
  getCampaign(@Param('id') id: string) {
    return this.campaignService.getCampaignById(id);
  }

  // Mutation routes
  @Post(':id/open')
  @Roles('analyst', 'guardian', 'staff')
  @HttpCode(204)
  async open(@Param('id', ParseUUIDPipe) id: string, @Request() req: any): Promise<void> {
    await this.campaignService.openCampaign(id, req.user.sub);
  }

  @Post(':id/confirm')
  @Roles('analyst', 'guardian', 'staff')
  @ApiOperation({ summary: 'Confirm a campaign as coordinated inauthentic behavior' })
  confirmCampaign(@Param('id') id: string, @Body() dto: CampaignConfirmDto, @Request() req: any) {
    return this.campaignService.confirmCampaign(id, dto, req.user.sub);
  }

  @Post(':id/dispute')
  @Roles('analyst', 'guardian', 'staff')
  disputeCampaign(@Param('id') id: string, @Body() dto: CampaignDisputeDto, @Request() req: any) {
    return this.campaignService.disputeCampaign(id, dto, req.user.sub);
  }

  @Post(':id/retract')
  @Roles('guardian', 'staff')
  retractCampaign(@Param('id') id: string, @Body() dto: CampaignRetractDto, @Request() req: any) {
    return this.campaignService.retractCampaign(id, dto, req.user.sub);
  }

  @Post(':id/enrich')
  @Roles('analyst', 'guardian', 'staff')
  enrichMetadata(@Param('id', ParseUUIDPipe) id: string) {
    return this.campaignService.enrichCampaignMetadata(id);
  }

  @Post('seed-metadata')
  @Roles('guardian', 'staff')
  seedMetadata() {
    return this.campaignService.seedAllCampaignMetadata();
  }
}
