import { Injectable, NotFoundException } from '@nestjs/common';
import { GuardianVoteRepository } from './guardian-vote.repository';

interface VoteRecord {
  vote: 'confirm' | 'reject';
  guardianId: string;
}

const VOTE_THRESHOLD = 0.66;
const MIN_VOTES = 3;

@Injectable()
export class GuardianVoteService {
  constructor(private readonly repo: GuardianVoteRepository) {}

  async castVote(dto: { campaign_id: string; vote: 'confirm' | 'reject'; rationale: string }, guardianId: string) {
    const campaign = await this.repo.findCampaign(dto.campaign_id);
    if (!campaign) throw new NotFoundException(`Campaign ${dto.campaign_id} not found`);

    const transitionType = dto.vote === 'confirm'
      ? `${campaign.status}->confirmed`
      : `${campaign.status}->disputed`;

    const { vote_id } = await this.repo.recordVote({
      campaign_id: dto.campaign_id,
      guardianId,
      vote: dto.vote,
      rationale: dto.rationale,
      transition_type: transitionType,
    });

    const allVotes: VoteRecord[] = await this.repo.findVotesForCampaign(dto.campaign_id);
    const consensusResult = this.evaluateConsensus(allVotes);

    let new_campaign_status: string | null = null;
    if (consensusResult.reached) {
      const newStatus = consensusResult.decision === 'confirm' ? 'confirmed' : 'disputed';
      await this.repo.transitionCampaignState(dto.campaign_id, newStatus, guardianId);
      new_campaign_status = newStatus;
    }

    return {
      campaign_id: dto.campaign_id,
      vote_id,
      vote: dto.vote,
      votes_recorded: allVotes.length,
      votes_required: MIN_VOTES,
      consensus_reached: consensusResult.reached,
      new_campaign_status,
    };
  }

  private evaluateConsensus(votes: VoteRecord[]): { reached: boolean; decision: 'confirm' | 'reject' | null } {
    if (votes.length < MIN_VOTES) return { reached: false, decision: null };

    const confirmCount = votes.filter(v => v.vote === 'confirm').length;
    const ratio = confirmCount / votes.length;

    if (ratio >= VOTE_THRESHOLD) return { reached: true, decision: 'confirm' };
    if (ratio <= (1 - VOTE_THRESHOLD)) return { reached: true, decision: 'reject' };
    return { reached: false, decision: null };
  }
}
