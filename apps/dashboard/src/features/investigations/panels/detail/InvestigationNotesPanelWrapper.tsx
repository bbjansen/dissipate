'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { InvestigationNotesPanel } from '@/features/investigations/components/InvestigationNotesPanel';

export function InvestigationNotesPanelWrapper(_props: IDockviewPanelProps) {
  return (
    <PanelShell>
      <InvestigationNotesPanel />
    </PanelShell>
  );
}
