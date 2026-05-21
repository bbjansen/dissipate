// apps/api/src/app/modules/dashboard/dashboard.module.ts
import { Module } from '@nestjs/common';
import { CampaignController } from './campaign/campaign.controller';
import { CampaignRepository } from './campaign/campaign.repository';
import { CampaignService } from './campaign/campaign.service';
import { PermalinkService } from './campaign/permalink.service';
import { CampaignTimelineRepository } from './campaign/campaign-timeline.repository';
import { CampaignGraphRepository } from './campaign/campaign-graph.repository';
import { CampaignAuditRepository } from './campaign/campaign-audit.repository';
import { CampaignAnalysisRepository } from './campaign/campaign-analysis.repository';
import { AnnotationRepository } from './campaign/annotation.repository';
import { AnnotationController } from './campaign/annotation.controller';
import { EvidenceController } from './campaign/evidence.controller';
import { GuardianController } from './guardian/guardian.controller';
import { GuardianVoteRepository } from './guardian/guardian-vote.repository';
import { GuardianVoteService } from './guardian/guardian-vote.service';

@Module({
  controllers: [CampaignController, EvidenceController, AnnotationController, GuardianController],
  providers: [
    CampaignRepository,
    CampaignAuditRepository,
    CampaignAnalysisRepository,
    AnnotationRepository,
    CampaignService,
    PermalinkService,
    GuardianVoteRepository,
    GuardianVoteService,
    CampaignTimelineRepository,
    CampaignGraphRepository,
  ],
  exports: [CampaignService],
})
export class DashboardModule {}
