'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { useCampaignDetailContext } from '@/features/campaigns/campaign-detail-context';
import { GuardianWorkflowPanel } from '@/features/guardian/guardian-workflow-panel';
import { AnalystReviewPanel } from '@/features/review/analyst-review-panel';

export function CampaignWorkflowPanelWrapper(_props: IDockviewPanelProps) {
  const { campaign, isGuardianRole, userTrustScore } = useCampaignDetailContext();
  if (!campaign) return null;
  return (
    <PanelShell>
      {isGuardianRole ? (
        <GuardianWorkflowPanel campaign={campaign} userTrustScore={userTrustScore} />
      ) : (
        <AnalystReviewPanel campaign={campaign} userTrustScore={userTrustScore} />
      )}
    </PanelShell>
  );
}
