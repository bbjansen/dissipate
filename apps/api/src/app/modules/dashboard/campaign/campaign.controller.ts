// apps/api/src/app/modules/dashboard/campaign/campaign.controller.ts
import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Request, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../../../../../../libs/common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../../../../../libs/common/guards/roles.guard';
import { Roles } from '../../../../../../../libs/common/decorators/roles.decorator';
import { CampaignService } from './campaign.service';
import { CampaignListQueryDto } from './dto/campaign-list-query.dto';
import { CampaignConfirmDto } from './dto/campaign-confirm.dto';
import { CampaignDisputeDto } from './dto/campaign-dispute.dto';
import { CampaignRetractDto } from './dto/campaign-retract.dto';
import { PermalinkService } from './permalink.service';
import { CampaignTimelineRepository } from './campaign-timeline.repository';
import { CampaignGraphRepository } from './campaign-graph.repository';

@Controller({ path: 'campaigns', version: '1' })
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('analyst', 'guardian', 'staff')
export class CampaignController {
  constructor(
    private readonly campaignService: CampaignService,
    private readonly permalinkService: PermalinkService,
    private readonly timelineRepo: CampaignTimelineRepository,
    private readonly graphRepo: CampaignGraphRepository,
  ) {}

  @Get()
  listCampaigns(@Query() query: CampaignListQueryDto) {
    return this.campaignService.listCampaigns(query);
  }

  @Get(':id')
  getCampaign(@Param('id') id: string) {
    return this.campaignService.getCampaignById(id);
  }

  @Post(':id/open')
  @HttpCode(204)
  async open(@Param('id', ParseUUIDPipe) id: string, @Request() req: any): Promise<void> {
    await this.campaignService.openCampaign(id, req.user.sub);
  }

  @Post(':id/confirm')
  confirmCampaign(@Param('id') id: string, @Body() dto: CampaignConfirmDto, @Request() req: any) {
    return this.campaignService.confirmCampaign(id, dto, req.user.sub);
  }

  @Post(':id/dispute')
  disputeCampaign(@Param('id') id: string, @Body() dto: CampaignDisputeDto, @Request() req: any) {
    return this.campaignService.disputeCampaign(id, dto, req.user.sub);
  }

  @Post(':id/retract')
  @Roles('guardian', 'staff')
  retractCampaign(@Param('id') id: string, @Body() dto: CampaignRetractDto, @Request() req: any) {
    return this.campaignService.retractCampaign(id, dto, req.user.sub);
  }

  @Get(':id/timeline')
  getTimeline(@Param('id') id: string) {
    return this.timelineRepo.getTimeline(id);
  }

  @Get(':id/graph')
  getGraph(@Param('id') id: string) {
    return this.graphRepo.getGraph(id);
  }

  @Get(':id/permalink')
  getPermalink(@Param('id') id: string) {
    return this.permalinkService.getPermalink(id);
  }
}
