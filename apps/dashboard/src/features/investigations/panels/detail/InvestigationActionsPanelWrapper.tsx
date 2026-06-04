'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { InvestigationActionsPanel } from '@/features/investigations/components/InvestigationActionsPanel';

export function InvestigationActionsPanelWrapper(_props: IDockviewPanelProps) {
  return (
    <PanelShell>
      <InvestigationActionsPanel />
    </PanelShell>
  );
}
