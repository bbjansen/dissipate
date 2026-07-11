'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */

import { PanelShell } from '@/shared/components/panel-shell';
import { useOptionalContext } from '@/shared/hooks/use-optional-context';
import { AlertFilterContext } from '../alert-filter-context';
import { useAlerts } from '../hooks/use-alerts';
import { AlertFeed } from '../alert-feed';
import type { PanelDataState } from '@/shared/components/panel-shell';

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
    <PanelShell
      state={state}
      emptyMessage="No active alerts"
      emptyHint="You're clear. Detected threats will surface here in real time as the pipeline flags coordinated behavior."
    >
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
