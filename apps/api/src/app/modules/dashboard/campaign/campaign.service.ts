import { ConflictException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { RabbitmqService } from '../../../../../../../libs/common/rabbitmq/rabbitmq.service';
import { CampaignRepository } from './campaign.repository';
import { CampaignListQueryDto } from './dto/campaign-list-query.dto';
import { CampaignConfirmDto } from './dto/campaign-confirm.dto';
import { CampaignDisputeDto } from './dto/campaign-dispute.dto';
import { CampaignRetractDto } from './dto/campaign-retract.dto';

const CONFIRMABLE = ['under_review'];
const DISPUTABLE = ['under_review', 'confirmed'];
const RETRACTABLE = ['under_review', 'confirmed', 'disputed'];

@Injectable()
export class CampaignService {
  constructor(
    private readonly repo: CampaignRepository,
    @Optional() private readonly queue?: RabbitmqService,
  ) {}

  async listCampaigns(query: CampaignListQueryDto) {
    return this.repo.findCampaigns(query, query);
  }

  async getCampaignById(id: string) {
    const campaign = await this.repo.findCampaignById(id);
    if (!campaign) throw new NotFoundException(`Campaign ${id} not found`);
    return campaign;
  }

  async confirmCampaign(id: string, dto: CampaignConfirmDto, analystId: string) {
    const campaign = await this.repo.findCampaignById(id);
    if (!campaign) throw new NotFoundException(`Campaign ${id} not found`);
    if (!CONFIRMABLE.includes(campaign.status)) {
      throw new ConflictException(`Cannot confirm campaign in state '${campaign.status}'`);
    }
    const result = await this.repo.transitionCampaignState(id, 'confirmed', dto, analystId);
    await this.queue?.publishToExchange('campaigns', 'campaign.confirmed', { campaign_id: id, transitioned_by: analystId });
    return result;
  }

  async disputeCampaign(id: string, dto: CampaignDisputeDto, analystId: string) {
    const campaign = await this.repo.findCampaignById(id);
    if (!campaign) throw new NotFoundException(`Campaign ${id} not found`);
    if (!DISPUTABLE.includes(campaign.status)) {
      throw new ConflictException(`Cannot dispute campaign in state '${campaign.status}'`);
    }
    const result = await this.repo.transitionCampaignState(id, 'disputed', dto, analystId);
    await this.queue?.publishToExchange('campaigns', 'campaign.disputed', { campaign_id: id, transitioned_by: analystId });
    return result;
  }

  async retractCampaign(id: string, dto: CampaignRetractDto, guardianId: string) {
    const campaign = await this.repo.findCampaignById(id);
    if (!campaign) throw new NotFoundException(`Campaign ${id} not found`);
    if (!RETRACTABLE.includes(campaign.status)) {
      throw new ConflictException(`Cannot retract campaign in state '${campaign.status}'`);
    }
    const result = await this.repo.transitionCampaignState(id, 'retracted', dto, guardianId);
    await this.queue?.publishToExchange('campaigns', 'campaign.retracted', { campaign_id: id, transitioned_by: guardianId });
    return result;
  }

  async openCampaign(id: string, actorSub: string): Promise<void> {
    const campaign = await this.repo.findCampaignById(id);
    if (!campaign) throw new NotFoundException(`Campaign ${id} not found`);
    if (campaign.status !== 'detected') {
      throw new ConflictException(`Cannot open campaign in state ${campaign.status}`);
    }
    await this.repo.transitionCampaignState(id, 'under_review', {}, actorSub);
  }

  async getRelatedCampaigns(id: string, limit = 10) {
    const campaign = await this.repo.findCampaignById(id);
    if (!campaign) throw new NotFoundException(`Campaign ${id} not found`);
    return this.repo.findRelatedCampaigns(id, limit);
  }

  async getGuardianQueue(guardianId: string) {
    return this.repo.findCampaignsAwaitingGuardianVote(guardianId);
  }
}
