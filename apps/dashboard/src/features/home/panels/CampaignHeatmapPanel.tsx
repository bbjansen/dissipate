'use client';

import { PanelShellBasic } from '@/shared/components/PanelShell';
import { CampaignActivityHeatmap } from '../CampaignActivityHeatmap';

export function CampaignHeatmapPanel() {
  return (
    <PanelShellBasic>
      <CampaignActivityHeatmap />
    </PanelShellBasic>
  );
}
