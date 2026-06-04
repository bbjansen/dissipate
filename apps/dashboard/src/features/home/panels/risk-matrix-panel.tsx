'use client';

import { PanelShellBasic } from '@/shared/components/panel-shell';
import { CampaignRiskMatrix } from '../campaign-risk-matrix';

export function RiskMatrixPanel() {
  return (
    <PanelShellBasic>
      <CampaignRiskMatrix />
    </PanelShellBasic>
  );
}
