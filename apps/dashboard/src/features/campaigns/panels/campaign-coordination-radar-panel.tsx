'use client';

import { PanelShellBasic } from '@/shared/components/panel-shell';
import { CampaignCoordinationRadar } from '../campaign-coordination-radar';

export function CampaignCoordinationRadarPanel() {
  return (
    <PanelShellBasic>
      <CampaignCoordinationRadar />
    </PanelShellBasic>
  );
}
