'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { useEntityDetailContext } from '@/features/entities/entity-detail-context';
import { EntityTypeDistribution } from '@/features/entities/entity-type-distribution';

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
