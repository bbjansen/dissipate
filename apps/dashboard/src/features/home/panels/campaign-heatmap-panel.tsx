'use client';

import { PanelShellBasic } from '@/shared/components/panel-shell';
import { CampaignActivityHeatmap } from '../campaign-activity-heatmap';

export function CampaignHeatmapPanel() {
  return (
    <PanelShellBasic>
      <CampaignActivityHeatmap />
    </PanelShellBasic>
  );
}
