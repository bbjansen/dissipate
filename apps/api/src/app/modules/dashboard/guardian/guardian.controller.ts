import { Body, Controller, Get, Post, Request } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { RabbitmqPublisher } from '@dissipate/common/rabbitmq/rabbitmq.publisher';
import { Roles } from '@dissipate/common/decorators/roles.decorator';
import { RequiredTier } from '@dissipate/common/decorators/required-tier.decorator';
import { CampaignService } from '../campaign/campaign.service';
import { GuardianVoteService } from './guardian-vote.service';
import { GuardianVoteDto } from './dto/guardian-vote.dto';
import { GuardianEscalateDto } from './dto/guardian-escalate.dto';

@ApiTags('Guardian')
@ApiBearerAuth()
@Controller({ path: 'guardian', version: '1' })
@Roles('guardian', 'staff')
@RequiredTier('guardian')
export class GuardianController {
  constructor(
    private readonly voteService: GuardianVoteService,
    private readonly campaignService: CampaignService,
    private readonly rabbitmq: RabbitmqPublisher
  ) {}

  @Get('queue')
  @ApiOperation({ summary: 'Get campaigns pending guardian review' })
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Fastify request typing not yet introduced; out of D1 scope.
  getQueue(@Request() req: any) {
    return this.campaignService.getGuardianQueue(req.user.sub);
  }

  @Post('vote')
  @ApiOperation({ summary: 'Cast a guardian vote on a campaign' })
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Fastify request typing not yet introduced; out of D1 scope.
  castVote(@Body() dto: GuardianVoteDto, @Request() req: any) {
    return this.voteService.castVote(dto, req.user.sub);
  }

  @Post('escalate')
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Fastify request typing not yet introduced; out of D1 scope.
  async escalate(@Body() dto: GuardianEscalateDto, @Request() req: any) {
    const escalated_at = new Date().toISOString();
    await this.rabbitmq.publishToExchange('campaigns', 'campaign.escalation', {
      campaign_id: dto.campaign_id,
      escalated_by: req.user.sub,
      escalated_at,
      reason: dto.escalation_reason,
    });
    return { campaign_id: dto.campaign_id, escalated_at };
  }
}
