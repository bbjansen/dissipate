import { render, screen } from '@testing-library/react';
import { QuorumCounter } from './quorum-counter';
import { computeWeightedQuorum } from './guardian-workflow-panel.hook';
import type { GuardianVote } from './guardian-workflow-panel.hook';

describe('QuorumCounter', () => {
  it('shows weighted vote progress bar', () => {
    const votes: GuardianVote[] = [
      {
        guardian_pseudonym: 'g1',
        decision: 'confirmed',
        bridging_score_at_review: 0.8,
        voted_at: '',
      },
      {
        guardian_pseudonym: 'g2',
        decision: 'confirmed',
        bridging_score_at_review: 0.6,
        voted_at: '',
      },
    ];
    render(<QuorumCounter votes={votes} requiredQuorum={3} />);
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(screen.getByText(/2\s*\/\s*3/)).toBeInTheDocument();
  });

  it('shows quorum met when weighted_vote >= 0.66 and count >= required', () => {
    const votes: GuardianVote[] = [
      {
        guardian_pseudonym: 'g1',
        decision: 'confirmed',
        bridging_score_at_review: 0.9,
        voted_at: '',
      },
      {
        guardian_pseudonym: 'g2',
        decision: 'confirmed',
        bridging_score_at_review: 0.7,
        voted_at: '',
      },
      {
        guardian_pseudonym: 'g3',
        decision: 'confirmed',
        bridging_score_at_review: 0.8,
        voted_at: '',
      },
    ];
    render(<QuorumCounter votes={votes} requiredQuorum={3} />);
    expect(screen.getByText(/quorum met/i)).toBeInTheDocument();
  });
});

describe('computeWeightedQuorum — retraction quorum', () => {
  it('retraction from detected state requires quorum=5, not 3', () => {
    const votes: GuardianVote[] = [
      {
        guardian_pseudonym: 'g1',
        decision: 'confirmed',
        bridging_score_at_review: 0.9,
        voted_at: '',
      },
      {
        guardian_pseudonym: 'g2',
        decision: 'confirmed',
        bridging_score_at_review: 0.8,
        voted_at: '',
      },
      {
        guardian_pseudonym: 'g3',
        decision: 'confirmed',
        bridging_score_at_review: 0.7,
        voted_at: '',
      },
    ];
    const result = computeWeightedQuorum(votes, 5);
    expect(result.quorum_met).toBe(false);
    expect(result.requiredQuorum).toBe(5);
  });

  it('retraction requires all 5 votes to meet quorum', () => {
    const votes: GuardianVote[] = [
      {
        guardian_pseudonym: 'g1',
        decision: 'confirmed',
        bridging_score_at_review: 0.9,
        voted_at: '',
      },
      {
        guardian_pseudonym: 'g2',
        decision: 'confirmed',
        bridging_score_at_review: 0.8,
        voted_at: '',
      },
      {
        guardian_pseudonym: 'g3',
        decision: 'confirmed',
        bridging_score_at_review: 0.7,
        voted_at: '',
      },
      {
        guardian_pseudonym: 'g4',
        decision: 'confirmed',
        bridging_score_at_review: 0.85,
        voted_at: '',
      },
      {
        guardian_pseudonym: 'g5',
        decision: 'confirmed',
        bridging_score_at_review: 0.75,
        voted_at: '',
      },
    ];
    const result = computeWeightedQuorum(votes, 5);
    expect(result.quorum_met).toBe(true);
    expect(result.requiredQuorum).toBe(5);
  });
});
