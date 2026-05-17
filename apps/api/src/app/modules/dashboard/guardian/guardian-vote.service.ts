// apps/api/src/app/modules/dashboard/guardian/guardian-vote.service.ts
import { Injectable, NotFoundException } from '@nestjs/common';

interface VoteRecord {
  vote: 'confirm' | 'reject';
  bridging_score: number;
  guardianId: string;
}

const VOTE_THRESHOLD = 0.66;
const ENTROPY_THRESHOLD = 0.4;
const MIN_VOTES = 3;

@Injectable()
export class GuardianVoteService {
  constructor(private readonly db: any) {}

  async castVote(dto: { campaign_id: string; vote: 'confirm' | 'reject'; rationale: string }, guardianId: string) {
    const campaign = await this.db.findCampaign(dto.campaign_id);
    if (!campaign) throw new NotFoundException(`Campaign ${dto.campaign_id} not found`);

    const bridgingScore = await this.db.findGuardianBridgingScore(guardianId);
    const { vote_id } = await this.db.recordVote({
      campaign_id: dto.campaign_id, guardianId, vote: dto.vote,
      rationale: dto.rationale, bridging_score: bridgingScore,
    });

    const allVotes: VoteRecord[] = await this.db.findVotesForCampaign(dto.campaign_id);
    const consensusResult = this.evaluateConsensus(allVotes);

    let new_campaign_status: string | null = null;
    if (consensusResult.reached) {
      const newStatus = consensusResult.decision === 'confirm' ? 'confirmed' : 'disputed';
      await this.db.transitionCampaignState(dto.campaign_id, newStatus, {}, guardianId);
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

  /** Public for direct unit testing of the formula */
  computeWeightedScore(votes: VoteRecord[]): number {
    const totalWeight = votes.reduce((sum, v) => sum + v.bridging_score, 0);
    if (totalWeight === 0) return 0;
    const weightedSum = votes
      .filter(v => v.vote === 'confirm')
      .reduce((sum, v) => sum + v.bridging_score, 0);
    return weightedSum / totalWeight;
  }

  private computeDiversityScore(votes: VoteRecord[]): number {
    if (votes.length < 2) return 0;
    // Diversity = coefficient of variation (std / mean) of bridging scores, capped at 1.0.
    // Identical scores → CV = 0 (no diversity); varied scores → CV > 0.
    const scores = votes.map(v => v.bridging_score);
    const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
    if (mean === 0) return 0;
    const variance = scores.map(s => (s - mean) ** 2).reduce((a, b) => a + b, 0) / scores.length;
    const std = Math.sqrt(variance);
    const cv = std / mean;
    return Math.min(1.0, cv); // normalise to [0,1]
  }

  private evaluateConsensus(votes: VoteRecord[]): { reached: boolean; decision: 'confirm' | 'reject' | null } {
    if (votes.length < MIN_VOTES) return { reached: false, decision: null };

    const weightedScore = this.computeWeightedScore(votes);
    const diversity = this.computeDiversityScore(votes);

    if (diversity < ENTROPY_THRESHOLD) return { reached: false, decision: null };

    if (weightedScore >= VOTE_THRESHOLD) return { reached: true, decision: 'confirm' };
    if (weightedScore <= (1 - VOTE_THRESHOLD)) return { reached: true, decision: 'reject' };
    return { reached: false, decision: null };
  }
}
