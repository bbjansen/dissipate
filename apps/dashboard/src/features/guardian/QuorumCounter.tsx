import { computeWeightedQuorum } from './GuardianWorkflowPanel.hook'
import type { GuardianVoteDto } from '@/features/campaigns/campaign.types'

interface Props { votes: GuardianVoteDto[]; requiredQuorum: number }

export function QuorumCounter({ votes, requiredQuorum }: Props) {
  const { weighted_vote, vote_count, quorum_met, progress_pct } = computeWeightedQuorum(votes, requiredQuorum)
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-sm">
        <span className="text-gray-400">Guardian votes</span>
        <span className="font-mono text-white">{vote_count} / {requiredQuorum}</span>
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
      <div className="flex items-center justify-between text-xs text-gray-400">
        <span>Weighted score: {(weighted_vote * 100).toFixed(0)}% (threshold 66%)</span>
        {quorum_met && <span className="font-semibold text-green-400">Quorum met</span>}
      </div>
    </div>
  )
}
