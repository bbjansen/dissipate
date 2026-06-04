'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { EvidenceBoardPanel } from '@/features/investigations/components/evidence-board-panel';

export function EvidenceBoardPanelWrapper(_props: IDockviewPanelProps) {
  return (
    <PanelShell>
      <EvidenceBoardPanel />
    </PanelShell>
  );
}
