'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { useEntityDetailContext } from '@/features/entities/entity-detail-context';
import { EntitySentimentOverTime } from '@/features/entities/entity-sentiment-over-time';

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
