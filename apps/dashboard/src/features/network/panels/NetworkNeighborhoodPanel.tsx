'use client'

import { useEffect, useState } from 'react'
import { PanelShellBasic } from '@/shared/components/PanelShell'
import { useNetworkContext } from '../NetworkContext'

export function NetworkNeighborhoodPanel() {
  const { liveGraph, selectedNodeId, setSelectedNodeId } = useNetworkContext()
  const [Comp, setComp] = useState<typeof import('@/features/network/NeighborhoodPanel').NeighborhoodPanel | null>(null)

  useEffect(() => {
    let cancelled = false
    import('@/features/network/NeighborhoodPanel').then((mod) => {
      if (!cancelled) setComp(() => mod.NeighborhoodPanel)
    })
    return () => { cancelled = true }
  }, [])

  if (!Comp) {
    return (
      <PanelShellBasic>
        <div className="flex h-full items-center justify-center">
          <svg className="h-5 w-5 animate-spin text-cyan-500" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
        </div>
      </PanelShellBasic>
    )
  }

  if (!selectedNodeId) {
    return (
      <PanelShellBasic>
        <div className="flex h-full flex-col items-center justify-center gap-2 text-content-muted">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="text-content-muted">
            <circle cx="12" cy="12" r="3" />
            <path d="M12 1v4M12 19v4M4.22 4.22l2.83 2.83M16.95 16.95l2.83 2.83M1 12h4M19 12h4M4.22 19.78l2.83-2.83M16.95 7.05l2.83-2.83" />
          </svg>
          <p className="text-xs">Click a node to inspect</p>
        </div>
      </PanelShellBasic>
    )
  }

  return (
    <Comp
      graph={liveGraph}
      nodeId={selectedNodeId}
      onClose={() => setSelectedNodeId(null)}
    />
  )
}
