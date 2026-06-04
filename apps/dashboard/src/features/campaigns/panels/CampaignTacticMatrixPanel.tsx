'use client';

import { PanelShellBasic } from '@/shared/components/PanelShell';
import { CampaignTacticMatrix } from '../CampaignTacticMatrix';

export function CampaignTacticMatrixPanel() {
  return (
    <PanelShellBasic>
      <CampaignTacticMatrix />
    </PanelShellBasic>
  );
}
