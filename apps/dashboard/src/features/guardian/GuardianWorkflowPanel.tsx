import { QuorumCounter } from './QuorumCounter'
import { RecusalNotice } from './RecusalNotice'
import type { CampaignDto } from '@/features/campaigns/campaign.types'

interface Props { campaign: CampaignDto; userTrustScore: number; action?: 'confirm' | 'retract' }

export function GuardianWorkflowPanel({ campaign, userTrustScore, action }: Props) {
  const isGuardian = userTrustScore >= 0.8
  const RETRACT_QUORUM = 5
  const CONFIRM_QUORUM = campaign.status === 'confirmed' ? 5 : 3
  const requiredQuorum = action === 'retract' ? RETRACT_QUORUM : CONFIRM_QUORUM

  if (campaign.recused) return <RecusalNotice />

  return (
    <section aria-label="Guardian governance" className="rounded-lg bg-gray-900 p-5 space-y-4">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-400">Guardian Governance</h3>
      <QuorumCounter votes={campaign.guardian_review.votes} requiredQuorum={requiredQuorum} />
      {!isGuardian && (
        <p className="text-xs text-gray-500">
          Guardian rank (trust score ≥ 0.8) required to vote. Your score: {userTrustScore.toFixed(2)}
        </p>
      )}
      <p className="text-xs text-gray-500">
        Retraction always requires 5 Guardians regardless of current state.
      </p>
    </section>
  )
}
