'use client';

import { PanelShellBasic } from '@/shared/components/PanelShell';
import { CampaignCoordinationRadar } from '../CampaignCoordinationRadar';

export function CampaignCoordinationRadarPanel() {
  return (
    <PanelShellBasic>
      <CampaignCoordinationRadar />
    </PanelShellBasic>
  );
}
