// apps/api/src/app/modules/dashboard/dashboard.module.ts
import { Module } from '@nestjs/common';
import { CampaignController } from './campaign/campaign.controller';
import { CampaignService } from './campaign/campaign.service';
import { PermalinkService } from './campaign/permalink.service';
import { CampaignTimelineRepository } from './campaign/campaign-timeline.repository';
import { CampaignGraphRepository } from './campaign/campaign-graph.repository';
import { EvidenceController } from './campaign/evidence.controller';
import { GuardianController } from './guardian/guardian.controller';
import { GuardianVoteService } from './guardian/guardian-vote.service';

@Module({
  controllers: [CampaignController, EvidenceController, GuardianController],
  providers: [CampaignService, PermalinkService, GuardianVoteService, CampaignTimelineRepository, CampaignGraphRepository],
  exports: [CampaignService],
})
export class DashboardModule {}
