'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { useEntityDetailContext } from '@/features/entities/EntityDetailContext';
import { EntityTypeDistribution } from '@/features/entities/EntityTypeDistribution';

export function EntityTypeDistributionPanelWrapper(_props: IDockviewPanelProps) {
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
          No co-occurrence data for type distribution
        </div>
      </PanelShell>
    );
  }

  return (
    <PanelShell>
      <EntityTypeDistribution coOccurrences={coOccurrences} />
    </PanelShell>
  );
}
