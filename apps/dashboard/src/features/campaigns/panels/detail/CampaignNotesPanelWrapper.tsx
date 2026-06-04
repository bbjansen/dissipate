'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { useCampaignDetailContext } from '@/features/campaigns/CampaignDetailContext';
import { CampaignNotesPanel } from '@/features/campaigns/CampaignNotesPanel';

export function CampaignNotesPanelWrapper(_props: IDockviewPanelProps) {
  const { campaignId } = useCampaignDetailContext();
  return (
    <PanelShell>
      <CampaignNotesPanel campaignId={campaignId} />
    </PanelShell>
  );
}
