'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { useCampaignDetailContext } from '@/features/campaigns/campaign-detail-context';
import { CampaignTimelinePanel } from '@/features/campaigns/campaign-timeline-panel';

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
