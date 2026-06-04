'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { useCampaignDetailContext } from '@/features/campaigns/CampaignDetailContext';
import { ThreatAssessmentPanel } from '@/features/campaigns/ThreatAssessmentPanel';

export function CampaignThreatPanelWrapper(_props: IDockviewPanelProps) {
  const { campaign } = useCampaignDetailContext();
  if (!campaign) return null;
  return (
    <PanelShell>
      <ThreatAssessmentPanel campaign={campaign} />
    </PanelShell>
  );
}
