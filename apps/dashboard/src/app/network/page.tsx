'use client'

import { useState } from 'react'
import dynamic from 'next/dynamic'
import { NetworkFilters } from '@/features/network/NetworkFilters'
import { NetworkLegend } from '@/features/network/NetworkLegend'
import { NetworkStats } from '@/features/network/NetworkStats'
import { useNetworkGraph, type NetworkFilterParams } from '@/features/network/hooks/useNetworkGraph'

const GlobalNetworkGraph = dynamic(
  () =>
    import('@/features/network/GlobalNetworkGraph').then(
      (mod) => mod.GlobalNetworkGraph,
    ),
  { ssr: false },
)

const DEFAULT_PARAMS: NetworkFilterParams = {
  hours: 24,
  min_weight: 0.5,
  limit: 500,
}

export default function NetworkPage() {
  const [params, setParams] = useState<NetworkFilterParams>(DEFAULT_PARAMS)
  const { data, isLoading, isError, error } = useNetworkGraph(params)

  return (
    <div className="flex h-screen flex-col">
      <div className="shrink-0 border-b border-gray-800 p-3">
        <NetworkFilters
          params={params}
          onApply={setParams}
          isLoading={isLoading}
        />
      </div>

      <div className="relative min-h-0 flex-1">
        {isLoading && !data && (
          <div className="flex h-full items-center justify-center">
            <p className="text-sm text-gray-400">Loading network graph...</p>
          </div>
        )}

        {isError && (
          <div className="flex h-full items-center justify-center">
            <p className="text-sm text-red-400">
              Failed to load network data: {error instanceof Error ? error.message : 'Unknown error'}
            </p>
          </div>
        )}

        {data && <GlobalNetworkGraph data={data} />}

        {data && (
          <div className="pointer-events-none absolute right-4 top-4">
            <NetworkStats
              nodeCount={data.nodes.length}
              edgeCount={data.edges.length}
            />
          </div>
        )}

        {data && (
          <div className="pointer-events-none absolute bottom-4 right-4">
            <NetworkLegend />
          </div>
        )}
      </div>
    </div>
  )
}
