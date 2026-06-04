'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { useCampaignDetailContext } from '@/features/campaigns/CampaignDetailContext';
import { CampaignTimelinePanel } from '@/features/campaigns/CampaignTimelinePanel';

export function CampaignTimelinePanelWrapper(_props: IDockviewPanelProps) {
  const { campaign, timelineData } = useCampaignDetailContext();
  if (!campaign) return null;
  return (
    <PanelShell>
      <CampaignTimelinePanel
        data={timelineData}
        peakActivity={campaign.peak_activity_at ?? null}
        firstObserved={campaign.first_activity_at}
        lastObserved={campaign.last_activity_at}
      />
    </PanelShell>
  );
}
