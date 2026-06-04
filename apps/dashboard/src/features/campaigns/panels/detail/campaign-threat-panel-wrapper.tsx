'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { useCampaignDetailContext } from '@/features/campaigns/campaign-detail-context';
import { ThreatAssessmentPanel } from '@/features/campaigns/threat-assessment-panel';

export function CampaignThreatPanelWrapper(_props: IDockviewPanelProps) {
  const { campaign } = useCampaignDetailContext();
  if (!campaign) return null;
  return (
    <PanelShell>
      <ThreatAssessmentPanel campaign={campaign} />
    </PanelShell>
  );
}
