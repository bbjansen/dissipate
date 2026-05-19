'use client'

import { PanelShell } from '@/shared/components/PanelShell'
import { useOptionalContext } from '@/shared/hooks/useOptionalContext'
import { AlertFilterContext } from '../AlertFilterContext'
import { useAlerts } from '../hooks/useAlerts'
import { AlertFeed } from '../AlertFeed'
import type { PanelDataState } from '@/shared/components/PanelShell'

function useAlertFeedData(): PanelDataState<{ alerts: any[]; isLoading: boolean; onAcknowledge?: any; onDismiss?: any; onClearFilters?: () => void }> {
  const ctx = useOptionalContext(AlertFilterContext)

  if (ctx) {
    return {
      data: !ctx.isLoading ? {
        alerts: ctx.displayedAlerts,
        isLoading: false,
        onAcknowledge: ctx.acknowledge?.mutate,
        onDismiss: ctx.dismiss?.mutate,
        onClearFilters: ctx.clearFilters,
      } : undefined,
      isLoading: ctx.isLoading,
      isEmpty: !ctx.isLoading && ctx.displayedAlerts.length === 0,
      isError: false,
    }
  }

  // eslint-disable-next-line react-hooks/rules-of-hooks
  const { data, isLoading } = useAlerts({ page: 1, limit: 20 })
  const alerts = data?.data ?? []

  return {
    data: !isLoading ? { alerts, isLoading: false, onClearFilters: () => {} } : undefined,
    isLoading,
    isEmpty: !isLoading && alerts.length === 0,
    isError: false,
  }
}

export function AlertFeedPanel() {
  const state = useAlertFeedData()

  return (
    <PanelShell state={state} emptyMessage="No alerts">
      {({ alerts, isLoading, onAcknowledge, onDismiss, onClearFilters }) => (
        <AlertFeed alerts={alerts} isLoading={isLoading} onAcknowledge={onAcknowledge} onDismiss={onDismiss} onClearFilters={onClearFilters} />
      )}
    </PanelShell>
  )
}
