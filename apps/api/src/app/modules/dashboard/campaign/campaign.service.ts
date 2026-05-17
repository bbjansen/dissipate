// apps/api/src/app/modules/dashboard/campaign/campaign.service.ts
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { CampaignListQueryDto } from './dto/campaign-list-query.dto';
import { CampaignConfirmDto } from './dto/campaign-confirm.dto';
import { CampaignDisputeDto } from './dto/campaign-dispute.dto';
import { CampaignRetractDto } from './dto/campaign-retract.dto';

const CONFIRMABLE = ['under_review'];
const DISPUTABLE = ['under_review', 'confirmed'];
const RETRACTABLE = ['under_review', 'confirmed', 'disputed'];

@Injectable()
export class CampaignService {
  constructor(private readonly db: any, private readonly queue?: any) {}

  async listCampaigns(query: CampaignListQueryDto) {
    const page = query.page ?? 1;
    const page_size = query.page_size ?? 20;
    const { rows, total } = await this.db.findCampaigns({ ...query, page, page_size });
    return { data: rows, meta: { total, page, page_size } };
  }

  async getCampaignById(id: string) {
    const campaign = await this.db.findCampaignById(id);
    if (!campaign) throw new NotFoundException(`Campaign ${id} not found`);
    return campaign;
  }

  async confirmCampaign(id: string, dto: CampaignConfirmDto, analystId: string) {
    const campaign = await this.db.findCampaignById(id);
    if (!campaign) throw new NotFoundException(`Campaign ${id} not found`);
    if (!CONFIRMABLE.includes(campaign.status)) {
      throw new ConflictException(`Cannot confirm campaign in status '${campaign.status}'`);
    }
    const result = await this.db.transitionCampaignState(id, 'confirmed', dto, analystId);
    await this.queue?.publish('campaign.confirmed', { campaign_id: id, transitioned_by: analystId });
    return result;
  }

  async disputeCampaign(id: string, dto: CampaignDisputeDto, analystId: string) {
    const campaign = await this.db.findCampaignById(id);
    if (!campaign) throw new NotFoundException(`Campaign ${id} not found`);
    if (!DISPUTABLE.includes(campaign.status)) {
      throw new ConflictException(`Cannot dispute campaign in status '${campaign.status}'`);
    }
    const result = await this.db.transitionCampaignState(id, 'disputed', dto, analystId);
    await this.queue?.publish('campaign.disputed', { campaign_id: id, transitioned_by: analystId });
    return result;
  }

  async retractCampaign(id: string, dto: CampaignRetractDto, guardianId: string) {
    const campaign = await this.db.findCampaignById(id);
    if (!campaign) throw new NotFoundException(`Campaign ${id} not found`);
    if (!RETRACTABLE.includes(campaign.status)) {
      throw new ConflictException(`Cannot retract campaign in status '${campaign.status}'`);
    }
    const result = await this.db.transitionCampaignState(id, 'retracted', dto, guardianId);
    await this.queue?.publish('campaign.retracted', { campaign_id: id, transitioned_by: guardianId });
    return result;
  }

  async openCampaign(id: string, actorSub: string): Promise<void> {
    const campaign = await this.db.findCampaignById(id);
    if (!campaign) throw new NotFoundException(`Campaign ${id} not found`);
    if (campaign.status !== 'detected') {
      throw new ConflictException(`Cannot open campaign in status ${campaign.status}`);
    }
    await this.db.transitionCampaignState(id, 'under_review', {}, actorSub);
  }

  async getGuardianQueue(guardianId: string) {
    // Returns campaigns in detected/under_review state where this guardian has not yet voted
    return this.db.findCampaignsAwaitingGuardianVote(guardianId);
  }
}
