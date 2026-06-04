'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { useCampaignDetailContext } from '@/features/campaigns/campaign-detail-context';
import { CampaignNotesPanel } from '@/features/campaigns/campaign-notes-panel';

export function CampaignNotesPanelWrapper(_props: IDockviewPanelProps) {
  const { campaignId } = useCampaignDetailContext();
  return (
    <PanelShell>
      <CampaignNotesPanel campaignId={campaignId} />
    </PanelShell>
  );
}
