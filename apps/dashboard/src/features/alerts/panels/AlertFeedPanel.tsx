'use client';

import { PanelShell } from '@/shared/components/PanelShell';
import { useOptionalContext } from '@/shared/hooks/useOptionalContext';
import { AlertFilterContext } from '../AlertFilterContext';
import { useAlerts } from '../hooks/useAlerts';
import { AlertFeed } from '../AlertFeed';
import type { PanelDataState } from '@/shared/components/PanelShell';

function useAlertFeedData(): PanelDataState<{
  alerts: any[];
  isLoading: boolean;
  onAcknowledge?: any;
  onDismiss?: any;
  onClearFilters?: () => void;
}> {
  const ctx = useOptionalContext(AlertFilterContext);
  const { data, isLoading, isError } = useAlerts({ page: 1, limit: 20 }, { enabled: !ctx });

  if (ctx) {
    return {
      data: !ctx.isLoading
        ? {
            alerts: ctx.displayedAlerts,
            isLoading: false,
            onAcknowledge: ctx.acknowledge?.mutate,
            onDismiss: ctx.dismiss?.mutate,
            onClearFilters: ctx.clearFilters,
          }
        : undefined,
      isLoading: ctx.isLoading,
      isEmpty: !ctx.isLoading && ctx.displayedAlerts.length === 0,
      isError: false,
    };
  }

  const alerts = data?.items ?? [];

  return {
    data: !isLoading ? { alerts, isLoading: false, onClearFilters: () => {} } : undefined,
    isLoading,
    isEmpty: !isLoading && alerts.length === 0,
    isError,
  };
}

export function AlertFeedPanel() {
  const state = useAlertFeedData();

  return (
    <PanelShell state={state} emptyMessage="No alerts">
      {({ alerts, isLoading, onAcknowledge, onDismiss, onClearFilters }) => (
        <AlertFeed
          alerts={alerts}
          isLoading={isLoading}
          onAcknowledge={onAcknowledge}
          onDismiss={onDismiss}
          onClearFilters={onClearFilters}
        />
      )}
    </PanelShell>
  );
}
