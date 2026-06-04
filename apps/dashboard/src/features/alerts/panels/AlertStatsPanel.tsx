'use client';

import { PanelShellBasic } from '@/shared/components/PanelShell';
import { AlertStats } from '../AlertStats';

export function AlertStatsPanel() {
  return (
    <PanelShellBasic>
      <AlertStats />
    </PanelShellBasic>
  );
}
