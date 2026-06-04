import { ConflictException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { RabbitmqPublisher } from '@dissipate/common/rabbitmq/rabbitmq.publisher';
import { CampaignRepository } from './campaign.repository';
import { CampaignAuditRepository } from './campaign-audit.repository';
import { AuditService } from '../../audit/audit.service';
import { CampaignListQueryDto } from './dto/campaign-list-query.dto';
import { CampaignConfirmDto } from './dto/campaign-confirm.dto';
import { CampaignDisputeDto } from './dto/campaign-dispute.dto';
import { CampaignRetractDto } from './dto/campaign-retract.dto';

const CONFIRMABLE = ['under_review'];
const DISPUTABLE = ['under_review', 'confirmed'];
const RETRACTABLE = ['under_review', 'confirmed', 'disputed'];

@Injectable()
export class CampaignService {
  // eslint-disable-next-line max-params -- pre-existing 4-dep ctor; out of D1 scope, see D follow-up.
  constructor(
    private readonly repo: CampaignRepository,
    private readonly auditRepo: CampaignAuditRepository,
    private readonly auditService: AuditService,
    @Optional() private readonly queue?: RabbitmqPublisher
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
    await this.auditRepo.logAction({
      campaign_id: id,
      action: 'confirmed',
      actor_id: analystId,
      details: { previous_status: campaign.status, review_notes: dto.review_notes },
    });
    this.auditService.log({
      actor_id: analystId,
      action: 'campaign.confirm',
      resource_type: 'campaign',
      resource_id: id,
      details: { previous_status: campaign.status },
    });
    await this.queue?.publishToExchange('campaigns', 'campaign.confirmed', {
      campaign_id: id,
      transitioned_by: analystId,
    });
    return result;
  }

  async disputeCampaign(id: string, dto: CampaignDisputeDto, analystId: string) {
    const campaign = await this.repo.findCampaignById(id);
    if (!campaign) throw new NotFoundException(`Campaign ${id} not found`);
    if (!DISPUTABLE.includes(campaign.status)) {
      throw new ConflictException(`Cannot dispute campaign in state '${campaign.status}'`);
    }
    const result = await this.repo.transitionCampaignState(id, 'disputed', dto, analystId);
    await this.auditRepo.logAction({
      campaign_id: id,
      action: 'disputed',
      actor_id: analystId,
      details: { previous_status: campaign.status },
    });
    this.auditService.log({
      actor_id: analystId,
      action: 'campaign.dispute',
      resource_type: 'campaign',
      resource_id: id,
      details: { previous_status: campaign.status },
    });
    await this.queue?.publishToExchange('campaigns', 'campaign.disputed', {
      campaign_id: id,
      transitioned_by: analystId,
    });
    return result;
  }

  async retractCampaign(id: string, dto: CampaignRetractDto, guardianId: string) {
    const campaign = await this.repo.findCampaignById(id);
    if (!campaign) throw new NotFoundException(`Campaign ${id} not found`);
    if (!RETRACTABLE.includes(campaign.status)) {
      throw new ConflictException(`Cannot retract campaign in state '${campaign.status}'`);
    }
    const result = await this.repo.transitionCampaignState(id, 'retracted', dto, guardianId);
    await this.auditRepo.logAction({
      campaign_id: id,
      action: 'retracted',
      actor_id: guardianId,
      details: { previous_status: campaign.status },
    });
    this.auditService.log({
      actor_id: guardianId,
      action: 'campaign.retract',
      resource_type: 'campaign',
      resource_id: id,
      details: { previous_status: campaign.status },
    });
    await this.queue?.publishToExchange('campaigns', 'campaign.retracted', {
      campaign_id: id,
      transitioned_by: guardianId,
    });
    return result;
  }

  async openCampaign(id: string, actorSub: string): Promise<void> {
    const campaign = await this.repo.findCampaignById(id);
    if (!campaign) throw new NotFoundException(`Campaign ${id} not found`);
    if (campaign.status !== 'detected') {
      throw new ConflictException(`Cannot open campaign in state ${campaign.status}`);
    }
    await this.repo.transitionCampaignState(id, 'under_review', {}, actorSub);
    await this.auditRepo.logAction({
      campaign_id: id,
      action: 'opened',
      actor_id: actorSub,
      details: { previous_status: campaign.status },
    });
    this.auditService.log({
      actor_id: actorSub,
      action: 'campaign.open',
      resource_type: 'campaign',
      resource_id: id,
      details: { previous_status: campaign.status },
    });
  }

  async getAuditLog(id: string) {
    const campaign = await this.repo.findCampaignById(id);
    if (!campaign) throw new NotFoundException(`Campaign ${id} not found`);
    return this.auditRepo.getAuditLog(id);
  }

  async getRelatedCampaigns(id: string, limit = 10) {
    const campaign = await this.repo.findCampaignById(id);
    if (!campaign) throw new NotFoundException(`Campaign ${id} not found`);
    return this.repo.findRelatedCampaigns(id, limit);
  }

  async getObservations(id: string, limit = 50) {
    const campaign = await this.repo.findCampaignById(id);
    if (!campaign) throw new NotFoundException(`Campaign ${id} not found`);
    return this.repo.findObservationsForCampaign(id, limit);
  }

  async enrichCampaignMetadata(id: string) {
    const campaign = await this.repo.findCampaignById(id);
    if (!campaign) throw new NotFoundException(`Campaign ${id} not found`);
    await this.repo.enrichCampaignMetadata(id);
    return { status: 'enriched', campaign_id: id };
  }

  async seedAllCampaignMetadata() {
    const enrichedCount = await this.repo.seedAllCampaignMetadata();
    return { status: 'seeded', enriched_count: enrichedCount };
  }

  async getGuardianQueue(guardianId: string) {
    return this.repo.findCampaignsAwaitingGuardianVote(guardianId);
  }
}
