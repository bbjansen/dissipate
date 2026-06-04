'use client';

import { PanelShellBasic } from '@/shared/components/panel-shell';
import { CampaignTacticMatrix } from '../campaign-tactic-matrix';

export function CampaignTacticMatrixPanel() {
  return (
    <PanelShellBasic>
      <CampaignTacticMatrix />
    </PanelShellBasic>
  );
}
