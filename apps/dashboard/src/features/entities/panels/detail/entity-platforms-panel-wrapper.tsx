'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { useEntityDetailContext } from '@/features/entities/entity-detail-context';
import { EntityPlatformBreakdown } from '@/features/entities/entity-platform-breakdown';

export function EntityPlatformsPanelWrapper(_props: IDockviewPanelProps) {
  const { accounts, accountsLoading } = useEntityDetailContext();

  if (accountsLoading) {
    return (
      <PanelShell>
        <div className="h-32 animate-pulse rounded-lg bg-gray-800/40" />
      </PanelShell>
    );
  }

  if (!accounts || accounts.length === 0) {
    return (
      <PanelShell>
        <div className="flex h-32 items-center justify-center text-xs text-content-muted">
          No platform data available
        </div>
      </PanelShell>
    );
  }

  return (
    <PanelShell>
      <EntityPlatformBreakdown accounts={accounts} />
    </PanelShell>
  );
}
