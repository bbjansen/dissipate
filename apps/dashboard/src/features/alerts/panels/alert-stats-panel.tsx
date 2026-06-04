'use client';

import { PanelShellBasic } from '@/shared/components/panel-shell';
import { AlertStats } from '../alert-stats';

export function AlertStatsPanel() {
  return (
    <PanelShellBasic>
      <AlertStats />
    </PanelShellBasic>
  );
}
