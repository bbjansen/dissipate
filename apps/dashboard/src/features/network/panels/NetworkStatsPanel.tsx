'use client'

import { PanelShellBasic } from '@/shared/components/PanelShell'
import { useNetworkContext } from '../NetworkContext'
import { NetworkStats } from '../NetworkStats'

export function NetworkStatsPanel() {
  const { stats, handleClusterSelect, selectedCluster } = useNetworkContext()

  if (!stats) {
    return (
      <PanelShellBasic>
        <p className="text-xs text-content-muted">No data</p>
      </PanelShellBasic>
    )
  }

  return (
    <PanelShellBasic>
      <NetworkStats
        nodeCount={stats.nodeCount}
        edgeCount={stats.edgeCount}
        avgWeight={stats.avgWeight}
        clusterCount={stats.clusterCount}
        clusters={stats.clusters}
        onClusterSelect={handleClusterSelect}
        selectedCluster={selectedCluster}
      />
    </PanelShellBasic>
  )
}
