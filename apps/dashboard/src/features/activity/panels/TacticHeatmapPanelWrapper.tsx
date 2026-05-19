'use client'

import { PanelShellBasic } from '@/shared/components/PanelShell'
import { useActivityFeed } from '@/features/home/hooks/useStats'
import { TacticHeatmapPanel as TacticHeatmapChart } from '../ActivityCharts'

export function TacticHeatmapPanelWrapper() {
  const { data } = useActivityFeed()
  const items = data ?? []

  if (items.length === 0) {
    return (
      <PanelShellBasic>
        <div className="flex items-center justify-center py-8">
          <p className="text-xs text-content-muted">Waiting for data...</p>
        </div>
      </PanelShellBasic>
    )
  }

  return (
    <PanelShellBasic>
      <TacticHeatmapChart items={items} />
    </PanelShellBasic>
  )
}
