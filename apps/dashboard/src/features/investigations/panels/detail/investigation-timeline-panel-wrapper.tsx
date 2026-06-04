'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { InvestigationTimelinePanel } from '@/features/investigations/components/investigation-timeline-panel';

export function InvestigationTimelinePanelWrapper(_props: IDockviewPanelProps) {
  return (
    <PanelShell>
      <InvestigationTimelinePanel />
    </PanelShell>
  );
}
