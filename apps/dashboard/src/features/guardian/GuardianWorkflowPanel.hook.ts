export interface GuardianVote {
  decision: string;
  bridging_score_at_review: number;
  guardian_pseudonym?: string;
  voted_at?: string;
}

export interface WeightedQuorum {
  weighted_vote: number;
  vote_count: number;
  requiredQuorum: number;
  quorum_met: boolean;
  progress_pct: number;
}

export function computeWeightedQuorum(
  votes: GuardianVote[],
  requiredQuorum: number
): WeightedQuorum {
  if (votes.length === 0) {
    return { weighted_vote: 0, vote_count: 0, requiredQuorum, quorum_met: false, progress_pct: 0 };
  }
  const sumWeightedVotes = votes.reduce((acc, v) => {
    const positive = v.decision === 'confirmed' ? 1 : 0;
    return acc + positive * v.bridging_score_at_review;
  }, 0);
  const sumBridging = votes.reduce((acc, v) => acc + v.bridging_score_at_review, 0);
  const weighted_vote = sumBridging > 0 ? sumWeightedVotes / sumBridging : 0;
  const quorum_met = votes.length >= requiredQuorum && weighted_vote >= 0.66;
  const progress_pct = Math.min(100, Math.round((votes.length / requiredQuorum) * 100));
  return { weighted_vote, vote_count: votes.length, requiredQuorum, quorum_met, progress_pct };
}

export function useGuardianWorkflow(votes: GuardianVote[], requiredQuorum: number) {
  return computeWeightedQuorum(votes, requiredQuorum);
}
