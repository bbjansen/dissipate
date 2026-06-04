'use client';

import { PanelShellBasic } from '@/shared/components/panel-shell';
import { ScoreDistributionChart } from '../score-distribution-chart';

export function ScoreDistributionPanel() {
  return (
    <PanelShellBasic>
      <ScoreDistributionChart />
    </PanelShellBasic>
  );
}
