'use client'

import { useOptionalContext } from '@/shared/hooks/useOptionalContext'
import { AlertFilterContext } from '../AlertFilterContext'
import { AlertFilters } from '../AlertFilters'
import { PanelShellBasic } from '@/shared/components/PanelShell'

export function AlertFiltersPanel() {
  const ctx = useOptionalContext(AlertFilterContext)

  if (!ctx) {
    return (
      <PanelShellBasic>
        <div className="flex h-full flex-col items-center justify-center gap-2 text-content-muted">
          <p className="text-xs">Use the Alerts page for full filter controls</p>
        </div>
      </PanelShellBasic>
    )
  }

  return (
    <PanelShellBasic>
      <AlertFilters
        filters={ctx.filters}
        onChange={ctx.setFilters}
        total={ctx.total}
        limit={20}
      />
    </PanelShellBasic>
  )
}
