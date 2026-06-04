'use client';

import { PanelShell } from '@/shared/components/panel-shell';
import { useCampaignBubblesData } from '../hooks/use-campaign-bubbles-data';
import { CampaignBubbleView } from '../campaign-bubble-view';

export function CampaignBubblesPanel() {
  const state = useCampaignBubblesData();

  return (
    <PanelShell state={state} emptyMessage="No campaigns to visualize">
      {({ campaigns }) => <CampaignBubbleView campaigns={campaigns} />}
    </PanelShell>
  );
}
