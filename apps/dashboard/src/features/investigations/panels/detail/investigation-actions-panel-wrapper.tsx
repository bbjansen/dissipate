'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { InvestigationActionsPanel } from '@/features/investigations/components/investigation-actions-panel';

export function InvestigationActionsPanelWrapper(_props: IDockviewPanelProps) {
  return (
    <PanelShell>
      <InvestigationActionsPanel />
    </PanelShell>
  );
}
