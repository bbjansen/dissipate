'use client';

import { PanelShellBasic } from '@/shared/components/PanelShell';
import { InvestigationStatsPanel } from '../components/InvestigationStatsPanel';

export function InvestigationStatsPanelWrapper() {
  return (
    <PanelShellBasic>
      <InvestigationStatsPanel />
    </PanelShellBasic>
  );
}
