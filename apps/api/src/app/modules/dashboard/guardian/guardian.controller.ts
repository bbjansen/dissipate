// apps/api/src/app/modules/dashboard/guardian/guardian.controller.ts
import { AmqpConnection } from '@golevelup/nestjs-rabbitmq';
import { Body, Controller, Get, Post, Request, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../../../../../../libs/common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../../../../../libs/common/guards/roles.guard';
import { Roles } from '../../../../../../../libs/common/decorators/roles.decorator';
import { CampaignService } from '../campaign/campaign.service';
import { GuardianVoteService } from './guardian-vote.service';
import { GuardianVoteDto } from './dto/guardian-vote.dto';
import { GuardianEscalateDto } from './dto/guardian-escalate.dto';

@Controller({ path: 'guardian', version: '1' })
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('guardian', 'staff')
export class GuardianController {
  constructor(
    private readonly voteService: GuardianVoteService,
    private readonly campaignService: CampaignService,
    private readonly amqp: AmqpConnection,
  ) {}

  @Get('queue')
  getQueue(@Request() req: any) {
    return this.campaignService.getGuardianQueue(req.user.sub);
  }

  @Post('vote')
  castVote(@Body() dto: GuardianVoteDto, @Request() req: any) {
    return this.voteService.castVote(dto, req.user.sub);
  }

  @Post('escalate')
  async escalate(@Body() dto: GuardianEscalateDto, @Request() req: any) {
    const escalated_at = new Date().toISOString();
    await this.amqp.publish('campaigns', 'campaign.escalation', {
      campaign_id: dto.campaign_id,
      escalated_by: req.user.sub,
      escalated_at,
      reason: dto.escalation_reason,
    });
    return { campaign_id: dto.campaign_id, escalated_at };
  }
}
