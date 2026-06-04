import { useAnalystReview } from './analyst-review-panel.hook';
import { ReviewActionButtons } from './review-action-buttons';
import { DisputeReasonForm } from './dispute-reason-form';
import { RetractConfirmModal } from './retract-confirm-modal';
import type { CampaignDto } from '@/features/campaigns/campaign.types';

interface Props {
  campaign: CampaignDto;
  userTrustScore: number;
}

export function AnalystReviewPanel({ campaign, userTrustScore }: Props) {
  const isGuardian = userTrustScore >= 0.8;
  const {
    pendingAction,
    setPendingAction,
    confirmMutation,
    disputeMutation,
    retractMutation,
    deferMutation,
  } = useAnalystReview(campaign.campaign_id);

  return (
    <section aria-label="Review actions" className="space-y-4">
      <ReviewActionButtons
        campaign={campaign}
        isGuardian={isGuardian}
        onConfirm={() =>
          confirmMutation.mutate({
            confidence_annotation: campaign.coordination_score,
            review_note: '',
          })
        }
        onDispute={() => setPendingAction('dispute')}
        onRetract={() => setPendingAction('retract')}
        onDefer={() => deferMutation.mutate()}
      />

      {pendingAction === 'dispute' && (
        <DisputeReasonForm
          onSubmit={(values) => disputeMutation.mutate(values)}
          onCancel={() => setPendingAction(null)}
        />
      )}

      {pendingAction === 'retract' && (
        <RetractConfirmModal
          onConfirm={() =>
            retractMutation.mutate({ retract_reason: 'guardian_retraction', review_note: '' })
          }
          onCancel={() => setPendingAction(null)}
        />
      )}
    </section>
  );
}
