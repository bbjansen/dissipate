import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { GuardianVoteRepository } from './guardian-vote.repository';

interface WeightedVoteRecord {
  vote: 'confirm' | 'reject';
  guardianId: string;
  bridging_score: number;
}

/** ADR-017: supermajority threshold for weighted consensus */
const VOTE_THRESHOLD = 0.66;

/** ADR-017: diversity threshold (coefficient of variation of bridging scores) */
const DIVERSITY_THRESHOLD = 0.4;

/** Default bridging score when no profile data is available */
const DEFAULT_BRIDGING_SCORE = 1.0;

type TransitionType =
  | 'standard_promotion' // detected -> confirmed, confidence < 0.9
  | 'high_confidence' // detected -> confirmed, confidence >= 0.9
  | 'reversal' // confirmed -> disputed
  | 'terminal'; // -> archived

/**
 * ADR-017 quorum requirements by transition type.
 *
 * | Transition                                        | Min reviewers |
 * |---------------------------------------------------|---------------|
 * | detected -> confirmed (confidence < 0.9)          | 3             |
 * | detected -> confirmed (confidence >= 0.9)         | 5             |
 * | confirmed -> disputed (reversal)                  | 5             |
 * | -> archived (terminal)                            | 5             |
 */
const QUORUM_MAP: Record<TransitionType, number> = {
  standard_promotion: 3,
  high_confidence: 5,
  reversal: 5,
  terminal: 5,
};

@Injectable()
export class GuardianVoteService {
  constructor(private readonly repo: GuardianVoteRepository) {}

  async castVote(
    dto: { campaign_id: string; vote: 'confirm' | 'reject'; rationale: string },
    guardianId: string
  ) {
    const campaign = await this.repo.findCampaign(dto.campaign_id);
    if (!campaign) throw new NotFoundException(`Campaign ${dto.campaign_id} not found`);

    // --- Recusal enforcement (ADR-017) ---
    // A guardian who contributed observations to a campaign is automatically
    // recused and cannot vote on it. This prevents conflict-of-interest.
    const hasContributed = await this.repo.hasContributedToCampaign(dto.campaign_id, guardianId);
    if (hasContributed) {
      throw new ConflictException('Cannot vote on campaigns you contributed to');
    }

    const transitionType =
      dto.vote === 'confirm' ? `${campaign.status}->confirmed` : `${campaign.status}->disputed`;

    // Resolve the guardian's bridging score for weighted voting
    const bridgingScore = await this.repo.findGuardianBridgingScore(guardianId);

    let vote_id: string;
    try {
      const result = await this.repo.recordVote({
        campaign_id: dto.campaign_id,
        guardianId,
        vote: dto.vote,
        rationale: dto.rationale,
        transition_type: transitionType,
        bridging_score: bridgingScore,
        recusal_status: 'active',
      });
      vote_id = result.vote_id;
    } catch (err: any) {
      if (err?.code === '23505') {
        throw new ConflictException('You have already voted on this campaign transition');
      }
      throw err;
    }

    const allVotes: WeightedVoteRecord[] = await this.repo.findVotesForCampaign(dto.campaign_id);

    // Determine the required quorum based on campaign state and confidence
    const requiredVotes = this.getRequiredVotes(campaign, dto.vote);

    const consensusResult = this.evaluateConsensus(allVotes, requiredVotes);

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
      votes_required: requiredVotes,
      consensus_reached: consensusResult.reached,
      weighted_score: consensusResult.weightedScore,
      diversity_score: consensusResult.diversityScore,
      diversity_met: consensusResult.diversityMet,
      new_campaign_status,
    };
  }

  /**
   * ADR-017 variable quorum: return the minimum number of votes required
   * based on the campaign's current state, confidence level, and vote direction.
   */
  getRequiredVotes(
    campaign: { status: string; coordination_score: number },
    voteDirection: 'confirm' | 'reject'
  ): number {
    const classification = this.classifyTransition(campaign, voteDirection);
    return QUORUM_MAP[classification];
  }

  /**
   * Classify a vote into one of the ADR-017 transition types to determine quorum.
   */
  classifyTransition(
    campaign: { status: string; coordination_score: number },
    voteDirection: 'confirm' | 'reject'
  ): TransitionType {
    // Reversals: confirmed -> disputed requires 5 votes
    if (voteDirection === 'reject' && campaign.status === 'confirmed') {
      return 'reversal';
    }

    // Terminal: -> archived requires 5 votes
    if (voteDirection === 'confirm' && campaign.status === 'confirmed') {
      return 'terminal';
    }

    // High-confidence promotions: detected -> confirmed with coordination_score >= 0.9
    if (voteDirection === 'confirm' && campaign.coordination_score >= 0.9) {
      return 'high_confidence';
    }

    // Standard promotions: detected -> confirmed with coordination_score < 0.9
    return 'standard_promotion';
  }

  /**
   * ADR-017 weighted consensus evaluation.
   *
   * Uses bridging-score-weighted voting instead of raw vote counts:
   *   weighted_vote = sum(vote_i * bridging_score_i) / sum(bridging_score_i)
   *
   * A vote_i is 1 for 'confirm' and 0 for 'reject'.
   *
   * Panel diversity is measured as the coefficient of variation (std/mean) of
   * bridging scores. Low-diversity panels (CV < 0.4) cannot reach consensus
   * automatically -- they are flagged for staff review.
   */
  evaluateConsensus(
    votes: WeightedVoteRecord[],
    requiredVotes: number
  ): {
    reached: boolean;
    decision: 'confirm' | 'reject' | null;
    weightedScore: number;
    diversityScore: number;
    diversityMet: boolean;
  } {
    if (votes.length < requiredVotes) {
      return {
        reached: false,
        decision: null,
        weightedScore: 0,
        diversityScore: 0,
        diversityMet: false,
      };
    }

    const weightedScore = this.computeWeightedScore(votes);
    const diversityScore = this.computeDiversityScore(votes);
    const diversityMet = diversityScore >= DIVERSITY_THRESHOLD;

    // Without sufficient diversity, consensus cannot be automatically applied.
    // The decision is held for staff review with a homogeneity flag.
    if (!diversityMet) {
      return { reached: false, decision: null, weightedScore, diversityScore, diversityMet };
    }

    if (weightedScore >= VOTE_THRESHOLD) {
      return { reached: true, decision: 'confirm', weightedScore, diversityScore, diversityMet };
    }
    if (weightedScore <= 1 - VOTE_THRESHOLD) {
      return { reached: true, decision: 'reject', weightedScore, diversityScore, diversityMet };
    }

    return { reached: false, decision: null, weightedScore, diversityScore, diversityMet };
  }

  /**
   * Compute the bridging-score-weighted vote ratio.
   *   weighted_vote = sum(vote_i * bridging_score_i) / sum(bridging_score_i)
   * where vote_i = 1 for confirm, 0 for reject.
   */
  computeWeightedScore(votes: WeightedVoteRecord[]): number {
    if (votes.length === 0) return 0;

    let weightedSum = 0;
    let totalWeight = 0;

    for (const v of votes) {
      const score = v.bridging_score ?? DEFAULT_BRIDGING_SCORE;
      const voteValue = v.vote === 'confirm' ? 1 : 0;
      weightedSum += voteValue * score;
      totalWeight += score;
    }

    if (totalWeight === 0) return 0;
    return weightedSum / totalWeight;
  }

  /**
   * Compute panel diversity as the coefficient of variation (CV) of bridging scores.
   * CV = standard_deviation / mean
   *
   * A panel where all members have identical bridging scores has CV = 0 (no diversity).
   * A panel with varied scores has a higher CV, indicating cross-partisan representation.
   */
  computeDiversityScore(votes: WeightedVoteRecord[]): number {
    if (votes.length < 2) return 0;

    const scores = votes.map((v) => v.bridging_score ?? DEFAULT_BRIDGING_SCORE);
    const mean = scores.reduce((sum, s) => sum + s, 0) / scores.length;

    if (mean === 0) return 0;

    const variance = scores.reduce((sum, s) => sum + (s - mean) ** 2, 0) / scores.length;
    const stdDev = Math.sqrt(variance);

    return stdDev / mean;
  }
}
