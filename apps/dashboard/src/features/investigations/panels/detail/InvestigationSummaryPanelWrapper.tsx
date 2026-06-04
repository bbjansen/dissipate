'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { InvestigationSummaryPanel } from '@/features/investigations/components/InvestigationSummaryPanel';

export function InvestigationSummaryPanelWrapper(_props: IDockviewPanelProps) {
  return (
    <PanelShell>
      <InvestigationSummaryPanel />
    </PanelShell>
  );
}
