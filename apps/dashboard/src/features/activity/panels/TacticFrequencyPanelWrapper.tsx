'use client'

import { PanelShellBasic } from '@/shared/components/PanelShell'
import { useActivityFeed } from '@/features/home/hooks/useStats'
import { TacticFrequencyChart } from '../TacticFrequencyChart'

export function TacticFrequencyPanelWrapper() {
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
      <TacticFrequencyChart items={items} />
    </PanelShellBasic>
  )
}
