// tests/unit/guardian/guardian-vote.service.spec.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GuardianVoteService } from '../../../apps/api/src/app/modules/dashboard/guardian/guardian-vote.service';

// Weighted formula: Σ(vote_i × bridging_score_i) / Σ(bridging_score_i) >= 0.66
// vote_i: 1 for 'confirm', 0 for 'reject'
// Diversity (coefficient of variation of bridging scores) must also be >= 0.4

const mockDb = {
  findCampaign: vi.fn(),
  recordVote: vi.fn(),
  findVotesForCampaign: vi.fn(),
  findGuardianBridgingScore: vi.fn(),
  transitionCampaignState: vi.fn(),
};

describe('GuardianVoteService', () => {
  let service: GuardianVoteService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new GuardianVoteService(mockDb as any);
  });

  it('records vote and returns non-consensus result when threshold not met', async () => {
    mockDb.findCampaign.mockResolvedValue({ campaign_id: 'abc', status: 'under_review' });
    mockDb.findGuardianBridgingScore.mockResolvedValue(0.8);
    mockDb.recordVote.mockResolvedValue({ vote_id: 'v1' });
    mockDb.findVotesForCampaign.mockResolvedValue([
      { guardianId: 'g1', vote: 'confirm', bridging_score: 0.8 },
    ]);

    const result = await service.castVote({
      campaign_id: 'abc',
      vote: 'confirm',
      rationale: 'Clear CIB signals present here.',
    }, 'g1');

    expect(result.consensus_reached).toBe(false);
    expect(result.new_campaign_status).toBe(null);
  });

  it('reaches confirm consensus when weighted score >= 0.66 and diversity >= 0.4', async () => {
    mockDb.findCampaign.mockResolvedValue({ campaign_id: 'abc', status: 'under_review' });
    mockDb.findGuardianBridgingScore.mockResolvedValue(0.9);
    mockDb.recordVote.mockResolvedValue({ vote_id: 'v2' });
    // 3 guardians, all confirm, scores [0.2, 0.6, 0.9]: mean=0.567, std≈0.287, cv≈0.506 >= 0.4
    // weighted = (0.2+0.6+0.9) / (0.2+0.6+0.9) = 1.0 >= 0.66 → confirm threshold met
    mockDb.findVotesForCampaign.mockResolvedValue([
      { guardianId: 'g1', vote: 'confirm', bridging_score: 0.2 },
      { guardianId: 'g2', vote: 'confirm', bridging_score: 0.6 },
      { guardianId: 'g3', vote: 'confirm', bridging_score: 0.9 },
    ]);
    mockDb.transitionCampaignState.mockResolvedValue({ new_status: 'confirmed' });

    const result = await service.castVote({
      campaign_id: 'abc', vote: 'confirm', rationale: 'All evidence supports confirmation.',
    }, 'g3');

    expect(result.consensus_reached).toBe(true);
    expect(result.new_campaign_status).toBe('confirmed');
  });

  it('computes weighted score correctly (manual check)', () => {
    // votes: g1 confirm (bs=0.6), g2 reject (bs=0.4), g3 confirm (bs=0.8)
    // weighted = (1*0.6 + 0*0.4 + 1*0.8) / (0.6+0.4+0.8) = 1.4/1.8 = 0.778 >= 0.66 → confirm
    const votes = [
      { vote: 'confirm', bridging_score: 0.6 },
      { vote: 'reject', bridging_score: 0.4 },
      { vote: 'confirm', bridging_score: 0.8 },
    ];
    const score = service.computeWeightedScore(votes as any);
    expect(score).toBeCloseTo(0.778, 2);
  });

  it('diversity below 0.4 prevents consensus even with score >= 0.66', async () => {
    mockDb.findCampaign.mockResolvedValue({ campaign_id: 'abc', status: 'under_review' });
    mockDb.findGuardianBridgingScore.mockResolvedValue(0.9);
    mockDb.recordVote.mockResolvedValue({ vote_id: 'v3' });
    // 3 guardians all with identical bridging scores → CV = std/mean = 0/0.9 = 0
    // diversity (coefficient of variation) = 0 < 0.4 threshold → consensus blocked
    mockDb.findVotesForCampaign.mockResolvedValue([
      { guardianId: 'g1', vote: 'confirm', bridging_score: 0.9 },
      { guardianId: 'g2', vote: 'confirm', bridging_score: 0.9 },
      { guardianId: 'g3', vote: 'confirm', bridging_score: 0.9 },
    ]);

    const result = await service.castVote({
      campaign_id: 'abc', vote: 'confirm', rationale: 'Strong signals detected here.',
    }, 'g3');

    // All identical bridging scores → zero diversity → consensus blocked despite high weighted score
    expect(result.consensus_reached).toBe(false);
  });
});
