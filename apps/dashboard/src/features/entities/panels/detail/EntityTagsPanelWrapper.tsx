'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { useEntityDetailContext } from '@/features/entities/EntityDetailContext';
import { EntityTagCloud } from '@/features/entities/EntityTagCloud';

export function EntityTagsPanelWrapper(_props: IDockviewPanelProps) {
  const { coOccurrences, coocLoading } = useEntityDetailContext();

  if (coocLoading) {
    return (
      <PanelShell>
        <div className="h-32 animate-pulse rounded-lg bg-gray-800/40" />
      </PanelShell>
    );
  }

  if (!coOccurrences || coOccurrences.length === 0) {
    return (
      <PanelShell>
        <div className="flex h-32 items-center justify-center text-xs text-content-muted">
          No tag data available
        </div>
      </PanelShell>
    );
  }

  return (
    <PanelShell>
      <EntityTagCloud coOccurrences={coOccurrences} />
    </PanelShell>
  );
}
