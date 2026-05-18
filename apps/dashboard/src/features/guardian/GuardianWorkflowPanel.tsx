import { QuorumCounter } from './QuorumCounter'
import { RecusalNotice } from './RecusalNotice'
import { DiversityScoreBadge } from './DiversityScoreBadge'
import { EscalationBanner } from './EscalationBanner'
import type { CampaignDto } from '@/features/campaigns/campaign.types'

interface GuardianReview {
  votes: Array<{ decision: string; bridging_score_at_review: number }>
  panel_diversity_score: number
}

interface Props {
  campaign: CampaignDto & { recused?: boolean; guardian_review?: GuardianReview }
  userTrustScore: number
  action?: 'confirm' | 'retract'
  escalated?: boolean
  escalationReason?: string
}

export function GuardianWorkflowPanel({ campaign, userTrustScore, action, escalated, escalationReason }: Props) {
  const isGuardian = userTrustScore >= 0.8
  const RETRACT_QUORUM = 5
  const CONFIRM_QUORUM = campaign.status === 'confirmed' ? 5 : 3
  const requiredQuorum = action === 'retract' ? RETRACT_QUORUM : CONFIRM_QUORUM

  if (campaign.recused) return <RecusalNotice />

  const votes = campaign.guardian_review?.votes ?? []
  const diversityScore = campaign.guardian_review?.panel_diversity_score ?? 0

  return (
    <section aria-label="Guardian governance" className="rounded-lg bg-gray-900 p-5 space-y-4">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-400">Guardian Governance</h3>
      <QuorumCounter votes={votes} requiredQuorum={requiredQuorum} />
      <DiversityScoreBadge score={diversityScore} />
      {!isGuardian && (
        <p className="text-xs text-gray-500">
          Guardian rank (trust score ≥ 0.8) required to vote. Your score: {userTrustScore.toFixed(2)}
        </p>
      )}
      <p className="text-xs text-gray-500">
        Retraction always requires 5 Guardians regardless of current state.
      </p>
      {escalated && <EscalationBanner reason={escalationReason} />}
    </section>
  )
}
