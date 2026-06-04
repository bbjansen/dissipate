'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { InvestigationTimelinePanel } from '@/features/investigations/components/InvestigationTimelinePanel';

export function InvestigationTimelinePanelWrapper(_props: IDockviewPanelProps) {
  return (
    <PanelShell>
      <InvestigationTimelinePanel />
    </PanelShell>
  );
}
