'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { useEntityDetailContext } from '@/features/entities/EntityDetailContext';
import { EntitySentimentOverTime } from '@/features/entities/EntitySentimentOverTime';

export function EntitySentimentPanelWrapper(_props: IDockviewPanelProps) {
  const { entityId, isLoading } = useEntityDetailContext();

  if (isLoading) {
    return (
      <PanelShell>
        <div className="h-48 animate-pulse rounded-lg bg-gray-800/40" />
      </PanelShell>
    );
  }

  return (
    <PanelShell>
      <EntitySentimentOverTime entityId={entityId} />
    </PanelShell>
  );
}
