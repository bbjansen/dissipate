'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { useEntityDetailContext } from '@/features/entities/EntityDetailContext';
import { EntityMentionChart } from '@/features/entities/EntityMentionChart';

export function EntityMentionsPanelWrapper(_props: IDockviewPanelProps) {
  const { coOccurrences, coocLoading } = useEntityDetailContext();

  if (coocLoading) {
    return (
      <PanelShell>
        <div className="h-48 animate-pulse rounded-lg bg-gray-800/40" />
      </PanelShell>
    );
  }

  if (!coOccurrences || coOccurrences.length === 0) {
    return (
      <PanelShell>
        <div className="flex h-32 items-center justify-center text-xs text-content-muted">
          No mention data available
        </div>
      </PanelShell>
    );
  }

  return (
    <PanelShell>
      <EntityMentionChart coOccurrences={coOccurrences} />
    </PanelShell>
  );
}
