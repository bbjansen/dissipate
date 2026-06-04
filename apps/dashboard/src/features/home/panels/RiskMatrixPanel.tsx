'use client';

import { PanelShellBasic } from '@/shared/components/PanelShell';
import { CampaignRiskMatrix } from '../CampaignRiskMatrix';

export function RiskMatrixPanel() {
  return (
    <PanelShellBasic>
      <CampaignRiskMatrix />
    </PanelShellBasic>
  );
}
