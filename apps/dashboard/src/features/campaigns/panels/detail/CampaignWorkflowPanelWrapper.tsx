'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { useCampaignDetailContext } from '@/features/campaigns/CampaignDetailContext';
import { GuardianWorkflowPanel } from '@/features/guardian/GuardianWorkflowPanel';
import { AnalystReviewPanel } from '@/features/review/AnalystReviewPanel';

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
