'use client';

import { PanelShellBasic } from '@/shared/components/panel-shell';
import { InvestigationStatsPanel } from '../components/investigation-stats-panel';

export function InvestigationStatsPanelWrapper() {
  return (
    <PanelShellBasic>
      <InvestigationStatsPanel />
    </PanelShellBasic>
  );
}
