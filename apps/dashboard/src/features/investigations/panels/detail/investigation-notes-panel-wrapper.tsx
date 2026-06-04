'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { InvestigationNotesPanel } from '@/features/investigations/components/investigation-notes-panel';

export function InvestigationNotesPanelWrapper(_props: IDockviewPanelProps) {
  return (
    <PanelShell>
      <InvestigationNotesPanel />
    </PanelShell>
  );
}
