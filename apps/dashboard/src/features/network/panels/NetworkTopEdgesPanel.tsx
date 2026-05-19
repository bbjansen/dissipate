'use client'

import { PanelShellBasic } from '@/shared/components/PanelShell'
import { useNetworkContext } from '../NetworkContext'
import { TopEdgesPanel } from '../TopEdgesPanel'

export function NetworkTopEdgesPanel() {
  const { filteredData, handleEdgeSelect } = useNetworkContext()

  if (!filteredData || filteredData.edges.length === 0) {
    return (
      <PanelShellBasic>
        <p className="text-xs text-content-muted">No edge data</p>
      </PanelShellBasic>
    )
  }

  return (
    <PanelShellBasic>
      <TopEdgesPanel data={filteredData} onEdgeSelect={handleEdgeSelect} />
    </PanelShellBasic>
  )
}
