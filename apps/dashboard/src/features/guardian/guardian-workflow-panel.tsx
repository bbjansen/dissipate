import { QuorumCounter } from './quorum-counter';
import { RecusalNotice } from './recusal-notice';
import { DiversityScoreBadge } from './diversity-score-badge';
import { EscalationBanner } from './escalation-banner';
import type { CampaignDto } from '@/features/campaigns/campaign.types';

interface GuardianReview {
  votes: Array<{ decision: string; bridging_score_at_review: number }>;
  panel_diversity_score: number;
}

interface Props {
  campaign: CampaignDto & { recused?: boolean; guardian_review?: GuardianReview };
  userTrustScore: number;
  action?: 'confirm' | 'retract';
  escalated?: boolean;
  escalationReason?: string;
}

export function GuardianWorkflowPanel({
  campaign,
  userTrustScore,
  action,
  escalated,
  escalationReason,
}: Props) {
  const isGuardian = userTrustScore >= 0.8;
  const RETRACT_QUORUM = 5;
  const CONFIRM_QUORUM = campaign.status === 'confirmed' ? 5 : 3;
  const requiredQuorum = action === 'retract' ? RETRACT_QUORUM : CONFIRM_QUORUM;

  if (campaign.recused) return <RecusalNotice />;

  const votes = campaign.guardian_review?.votes ?? [];
  const diversityScore = campaign.guardian_review?.panel_diversity_score ?? 0;

  return (
    <section aria-label="Guardian governance" className="space-y-4">
      <QuorumCounter votes={votes} requiredQuorum={requiredQuorum} />
      <DiversityScoreBadge score={diversityScore} />
      {!isGuardian && (
        <p className="text-xs text-content-muted">
          Guardian rank (trust score ≥ 0.8) required to vote. Your score:{' '}
          {userTrustScore.toFixed(2)}
        </p>
      )}
      <p className="text-xs text-content-muted">
        Retraction always requires 5 Guardians regardless of current state.
      </p>
      {escalated && <EscalationBanner reason={escalationReason} />}
    </section>
  );
}
