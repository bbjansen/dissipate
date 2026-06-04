import { computeWeightedQuorum } from './guardian-workflow-panel.hook';
import type { GuardianVote } from './guardian-workflow-panel.hook';

interface Props {
  votes: GuardianVote[];
  requiredQuorum: number;
}

export function QuorumCounter({ votes, requiredQuorum }: Props) {
  const { weighted_vote, vote_count, quorum_met, progress_pct } = computeWeightedQuorum(
    votes,
    requiredQuorum
  );
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs">
        <span className="text-content-secondary">Guardian votes</span>
        <span className="font-mono text-content">
          {vote_count} / {requiredQuorum}
        </span>
      </div>
      <div
        role="progressbar"
        aria-valuenow={progress_pct}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-2 w-full overflow-hidden rounded-full bg-gray-700"
      >
        <div
          className={`h-full transition-all ${quorum_met ? 'bg-green-500' : 'bg-amber-500'}`}
          style={{ width: `${progress_pct}%` }}
        />
      </div>
      <div className="flex items-center justify-between text-xs text-content-secondary">
        <span>Weighted score: {(weighted_vote * 100).toFixed(0)}% (threshold 66%)</span>
        {quorum_met && <span className="font-semibold text-green-400">Quorum met</span>}
      </div>
    </div>
  );
}
