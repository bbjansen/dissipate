'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { InvestigationSummaryPanel } from '@/features/investigations/components/investigation-summary-panel';

export function InvestigationSummaryPanelWrapper(_props: IDockviewPanelProps) {
  return (
    <PanelShell>
      <InvestigationSummaryPanel />
    </PanelShell>
  );
}
