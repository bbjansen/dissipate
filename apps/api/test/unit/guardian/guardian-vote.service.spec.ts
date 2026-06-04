import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GuardianVoteService } from '../../../src/app/modules/dashboard/guardian/guardian-vote.service';

// ADR-017 weighted formula: sum(vote_i * bridging_score_i) / sum(bridging_score_i) >= 0.66
// vote_i: 1 for 'confirm', 0 for 'reject'
// Diversity (coefficient of variation of bridging scores) must also be >= 0.4

const mockDb = {
  findCampaign: vi.fn(),
  hasContributedToCampaign: vi.fn(),
  recordVote: vi.fn(),
  findVotesForCampaign: vi.fn(),
  findGuardianBridgingScore: vi.fn(),
  transitionCampaignState: vi.fn(),
};

describe('GuardianVoteService', () => {
  let service: GuardianVoteService;

  beforeEach(() => {
    vi.clearAllMocks();
    mockDb.hasContributedToCampaign.mockResolvedValue(false);
    mockDb.findGuardianBridgingScore.mockResolvedValue(0.8);
    service = new GuardianVoteService(mockDb as any);
  });

  // ── Recusal enforcement ──────────────────────────────────────────────

  describe('recusal enforcement', () => {
    it('rejects vote with 409 when guardian contributed observations to campaign', async () => {
      mockDb.findCampaign.mockResolvedValue({
        campaign_id: 'abc',
        status: 'detected',
        coordination_score: 0.7,
      });
      mockDb.hasContributedToCampaign.mockResolvedValue(true);

      await expect(
        service.castVote(
          { campaign_id: 'abc', vote: 'confirm', rationale: 'Looks coordinated to me.' },
          'g1'
        )
      ).rejects.toThrow('Cannot vote on campaigns you contributed to');

      expect(mockDb.recordVote).not.toHaveBeenCalled();
    });

    it('allows vote when guardian has not contributed to campaign', async () => {
      mockDb.findCampaign.mockResolvedValue({
        campaign_id: 'abc',
        status: 'detected',
        coordination_score: 0.5,
      });
      mockDb.hasContributedToCampaign.mockResolvedValue(false);
      mockDb.recordVote.mockResolvedValue({ vote_id: 'v1' });
      mockDb.findVotesForCampaign.mockResolvedValue([
        { guardianId: 'g1', vote: 'confirm', bridging_score: 0.8 },
      ]);

      const result = await service.castVote(
        { campaign_id: 'abc', vote: 'confirm', rationale: 'Clear CIB signals present here.' },
        'g1'
      );

      expect(result.vote_id).toBe('v1');
      expect(mockDb.recordVote).toHaveBeenCalledTimes(1);
    });

    it('passes recusal_status=active to recordVote for non-recused guardians', async () => {
      mockDb.findCampaign.mockResolvedValue({
        campaign_id: 'abc',
        status: 'detected',
        coordination_score: 0.5,
      });
      mockDb.recordVote.mockResolvedValue({ vote_id: 'v1' });
      mockDb.findVotesForCampaign.mockResolvedValue([]);

      await service.castVote(
        { campaign_id: 'abc', vote: 'confirm', rationale: 'Sufficient evidence visible.' },
        'g1'
      );

      expect(mockDb.recordVote).toHaveBeenCalledWith(
        expect.objectContaining({ recusal_status: 'active' })
      );
    });
  });

  // ── Variable quorum ──────────────────────────────────────────────────

  describe('variable quorum (getRequiredVotes)', () => {
    it('returns 3 for standard promotion (detected -> confirmed, confidence < 0.9)', () => {
      const campaign = { status: 'detected', coordination_score: 0.7 };
      expect(service.getRequiredVotes(campaign, 'confirm')).toBe(3);
    });

    it('returns 5 for high-confidence promotion (coordination_score >= 0.9)', () => {
      const campaign = { status: 'detected', coordination_score: 0.95 };
      expect(service.getRequiredVotes(campaign, 'confirm')).toBe(5);
    });

    it('returns 5 for reversal (confirmed -> disputed)', () => {
      const campaign = { status: 'confirmed', coordination_score: 0.8 };
      expect(service.getRequiredVotes(campaign, 'reject')).toBe(5);
    });

    it('returns 5 for terminal transition (confirmed -> archived)', () => {
      const campaign = { status: 'confirmed', coordination_score: 0.8 };
      expect(service.getRequiredVotes(campaign, 'confirm')).toBe(5);
    });

    it('returns 3 for standard rejection (detected -> disputed)', () => {
      const campaign = { status: 'detected', coordination_score: 0.5 };
      expect(service.getRequiredVotes(campaign, 'reject')).toBe(3);
    });

    it('returns dynamic quorum in castVote response', async () => {
      mockDb.findCampaign.mockResolvedValue({
        campaign_id: 'abc',
        status: 'detected',
        coordination_score: 0.95,
      });
      mockDb.recordVote.mockResolvedValue({ vote_id: 'v1' });
      mockDb.findVotesForCampaign.mockResolvedValue([
        { guardianId: 'g1', vote: 'confirm', bridging_score: 0.8 },
      ]);

      const result = await service.castVote(
        {
          campaign_id: 'abc',
          vote: 'confirm',
          rationale: 'High-confidence campaign needs scrutiny.',
        },
        'g1'
      );

      // High-confidence promotion requires 5 votes
      expect(result.votes_required).toBe(5);
      expect(result.consensus_reached).toBe(false);
    });
  });

  // ── Weighted voting ──────────────────────────────────────────────────

  describe('weighted voting (computeWeightedScore)', () => {
    it('computes weighted score correctly (manual check)', () => {
      // votes: g1 confirm (bs=0.6), g2 reject (bs=0.4), g3 confirm (bs=0.8)
      // weighted = (1*0.6 + 0*0.4 + 1*0.8) / (0.6+0.4+0.8) = 1.4/1.8 = 0.778
      const votes = [
        { vote: 'confirm' as const, guardianId: 'g1', bridging_score: 0.6 },
        { vote: 'reject' as const, guardianId: 'g2', bridging_score: 0.4 },
        { vote: 'confirm' as const, guardianId: 'g3', bridging_score: 0.8 },
      ];
      const score = service.computeWeightedScore(votes);
      expect(score).toBeCloseTo(0.778, 2);
    });

    it('returns 0 for empty votes', () => {
      expect(service.computeWeightedScore([])).toBe(0);
    });

    it('handles all-reject votes', () => {
      const votes = [
        { vote: 'reject' as const, guardianId: 'g1', bridging_score: 0.5 },
        { vote: 'reject' as const, guardianId: 'g2', bridging_score: 0.7 },
      ];
      expect(service.computeWeightedScore(votes)).toBe(0);
    });

    it('handles all-confirm votes', () => {
      const votes = [
        { vote: 'confirm' as const, guardianId: 'g1', bridging_score: 0.5 },
        { vote: 'confirm' as const, guardianId: 'g2', bridging_score: 0.7 },
      ];
      expect(service.computeWeightedScore(votes)).toBe(1.0);
    });

    it('weighs high bridging scores more heavily', () => {
      // g1 confirm with low score, g2 reject with high score
      // weighted = (1*0.1 + 0*0.9) / (0.1+0.9) = 0.1 -- reject wins due to weight
      const votes = [
        { vote: 'confirm' as const, guardianId: 'g1', bridging_score: 0.1 },
        { vote: 'reject' as const, guardianId: 'g2', bridging_score: 0.9 },
      ];
      expect(service.computeWeightedScore(votes)).toBeCloseTo(0.1, 2);
    });
  });

  // ── Diversity scoring ────────────────────────────────────────────────

  describe('diversity scoring (computeDiversityScore)', () => {
    it('returns 0 for single vote', () => {
      const votes = [{ vote: 'confirm' as const, guardianId: 'g1', bridging_score: 0.9 }];
      expect(service.computeDiversityScore(votes)).toBe(0);
    });

    it('returns 0 for identical bridging scores (no diversity)', () => {
      const votes = [
        { vote: 'confirm' as const, guardianId: 'g1', bridging_score: 0.9 },
        { vote: 'confirm' as const, guardianId: 'g2', bridging_score: 0.9 },
        { vote: 'confirm' as const, guardianId: 'g3', bridging_score: 0.9 },
      ];
      expect(service.computeDiversityScore(votes)).toBe(0);
    });

    it('returns high CV for varied bridging scores', () => {
      // scores [0.2, 0.6, 0.9]: mean=0.567, std~=0.287, cv~=0.506
      const votes = [
        { vote: 'confirm' as const, guardianId: 'g1', bridging_score: 0.2 },
        { vote: 'confirm' as const, guardianId: 'g2', bridging_score: 0.6 },
        { vote: 'confirm' as const, guardianId: 'g3', bridging_score: 0.9 },
      ];
      const diversity = service.computeDiversityScore(votes);
      expect(diversity).toBeGreaterThan(0.4);
      expect(diversity).toBeCloseTo(0.506, 2);
    });
  });

  // ── Consensus evaluation ─────────────────────────────────────────────

  describe('evaluateConsensus', () => {
    it('returns non-consensus when quorum not met', () => {
      const votes = [{ guardianId: 'g1', vote: 'confirm' as const, bridging_score: 0.8 }];
      const result = service.evaluateConsensus(votes, 3);
      expect(result.reached).toBe(false);
      expect(result.decision).toBeNull();
    });

    it('reaches confirm consensus when weighted score >= 0.66 and diversity >= 0.4', () => {
      // scores [0.2, 0.6, 0.9]: diversity = 0.506 >= 0.4
      // all confirm: weighted = 1.0 >= 0.66
      const votes = [
        { guardianId: 'g1', vote: 'confirm' as const, bridging_score: 0.2 },
        { guardianId: 'g2', vote: 'confirm' as const, bridging_score: 0.6 },
        { guardianId: 'g3', vote: 'confirm' as const, bridging_score: 0.9 },
      ];
      const result = service.evaluateConsensus(votes, 3);
      expect(result.reached).toBe(true);
      expect(result.decision).toBe('confirm');
      expect(result.diversityMet).toBe(true);
    });

    it('blocks consensus when diversity below threshold', () => {
      // All identical bridging scores -> CV = 0 < 0.4
      const votes = [
        { guardianId: 'g1', vote: 'confirm' as const, bridging_score: 0.9 },
        { guardianId: 'g2', vote: 'confirm' as const, bridging_score: 0.9 },
        { guardianId: 'g3', vote: 'confirm' as const, bridging_score: 0.9 },
      ];
      const result = service.evaluateConsensus(votes, 3);
      expect(result.reached).toBe(false);
      expect(result.diversityMet).toBe(false);
      expect(result.weightedScore).toBe(1.0);
    });

    it('reaches reject consensus when weighted score <= 0.34', () => {
      // scores [0.2, 0.6, 0.9]: mean=0.567, std~=0.287, CV~=0.506 >= 0.4
      // all reject: weighted = 0 <= 0.34
      const votes = [
        { guardianId: 'g1', vote: 'reject' as const, bridging_score: 0.2 },
        { guardianId: 'g2', vote: 'reject' as const, bridging_score: 0.6 },
        { guardianId: 'g3', vote: 'reject' as const, bridging_score: 0.9 },
      ];
      const result = service.evaluateConsensus(votes, 3);
      expect(result.reached).toBe(true);
      expect(result.decision).toBe('reject');
    });

    it('does not reach consensus in mixed vote with score between thresholds', () => {
      // g1 confirm(0.5), g2 reject(0.3), g3 confirm(0.4)
      // weighted = (0.5+0.4)/(0.5+0.3+0.4) = 0.9/1.2 = 0.75 >= 0.66
      // But diversity: scores [0.5, 0.3, 0.4], mean=0.4, std~=0.082, cv~=0.204 < 0.4
      // diversity fails
      const votes = [
        { guardianId: 'g1', vote: 'confirm' as const, bridging_score: 0.5 },
        { guardianId: 'g2', vote: 'reject' as const, bridging_score: 0.3 },
        { guardianId: 'g3', vote: 'confirm' as const, bridging_score: 0.4 },
      ];
      const result = service.evaluateConsensus(votes, 3);
      expect(result.reached).toBe(false);
      expect(result.diversityMet).toBe(false);
    });
  });

  // ── Integration: castVote with all features ──────────────────────────

  describe('castVote integration', () => {
    it('records vote and returns non-consensus when quorum not met', async () => {
      mockDb.findCampaign.mockResolvedValue({
        campaign_id: 'abc',
        status: 'detected',
        coordination_score: 0.7,
      });
      mockDb.recordVote.mockResolvedValue({ vote_id: 'v1' });
      mockDb.findVotesForCampaign.mockResolvedValue([
        { guardianId: 'g1', vote: 'confirm', bridging_score: 0.8 },
      ]);

      const result = await service.castVote(
        {
          campaign_id: 'abc',
          vote: 'confirm',
          rationale: 'Clear CIB signals present here.',
        },
        'g1'
      );

      expect(result.consensus_reached).toBe(false);
      expect(result.new_campaign_status).toBeNull();
      expect(result.votes_required).toBe(3);
    });

    it('reaches confirm consensus and transitions campaign state', async () => {
      mockDb.findCampaign.mockResolvedValue({
        campaign_id: 'abc',
        status: 'detected',
        coordination_score: 0.7,
      });
      mockDb.recordVote.mockResolvedValue({ vote_id: 'v2' });
      // Diverse scores: [0.2, 0.6, 0.9] -> CV > 0.4, all confirm -> weighted = 1.0
      mockDb.findVotesForCampaign.mockResolvedValue([
        { guardianId: 'g1', vote: 'confirm', bridging_score: 0.2 },
        { guardianId: 'g2', vote: 'confirm', bridging_score: 0.6 },
        { guardianId: 'g3', vote: 'confirm', bridging_score: 0.9 },
      ]);
      mockDb.transitionCampaignState.mockResolvedValue(undefined);

      const result = await service.castVote(
        {
          campaign_id: 'abc',
          vote: 'confirm',
          rationale: 'All evidence supports confirmation.',
        },
        'g3'
      );

      expect(result.consensus_reached).toBe(true);
      expect(result.new_campaign_status).toBe('confirmed');
      expect(result.diversity_met).toBe(true);
    });

    it('stores bridging score on recorded vote', async () => {
      mockDb.findCampaign.mockResolvedValue({
        campaign_id: 'abc',
        status: 'detected',
        coordination_score: 0.5,
      });
      mockDb.findGuardianBridgingScore.mockResolvedValue(0.75);
      mockDb.recordVote.mockResolvedValue({ vote_id: 'v1' });
      mockDb.findVotesForCampaign.mockResolvedValue([]);

      await service.castVote(
        { campaign_id: 'abc', vote: 'confirm', rationale: 'Sufficient evidence observed.' },
        'g1'
      );

      expect(mockDb.recordVote).toHaveBeenCalledWith(
        expect.objectContaining({ bridging_score: 0.75 })
      );
    });
  });
});
