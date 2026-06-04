'use client';

import { PanelShellBasic } from '@/shared/components/PanelShell';
import { ScoreDistributionChart } from '../ScoreDistributionChart';

export function ScoreDistributionPanel() {
  return (
    <PanelShellBasic>
      <ScoreDistributionChart />
    </PanelShellBasic>
  );
}
