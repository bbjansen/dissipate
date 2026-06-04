'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { EvidenceBoardPanel } from '@/features/investigations/components/EvidenceBoardPanel';

export function EvidenceBoardPanelWrapper(_props: IDockviewPanelProps) {
  return (
    <PanelShell>
      <EvidenceBoardPanel />
    </PanelShell>
  );
}
