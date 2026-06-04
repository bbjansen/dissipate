'use client';

import { PanelShell } from '@/shared/components/PanelShell';
import { useCampaignBubblesData } from '../hooks/useCampaignBubblesData';
import { CampaignBubbleView } from '../CampaignBubbleView';

export function CampaignBubblesPanel() {
  const state = useCampaignBubblesData();

  return (
    <PanelShell state={state} emptyMessage="No campaigns to visualize">
      {({ campaigns }) => <CampaignBubbleView campaigns={campaigns} />}
    </PanelShell>
  );
}
