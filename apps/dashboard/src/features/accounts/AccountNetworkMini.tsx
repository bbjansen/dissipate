'use client'

import { useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import MultiGraph from 'graphology'
import forceAtlas2 from 'graphology-layout-forceatlas2'
import { useAccountEdges } from './hooks/useAccounts'
import { EDGE_COLOR_MAP, EDGE_THICKNESS_MAP } from '@/features/network/network.constants'
import type { EdgeType } from '@/features/network/network.constants'

interface Props {
  accountId: string
  automationScore: number
  coordinationScore: number
}

function nodeColor(score: number): string {
  if (score >= 0.85) return '#dc2626'
  if (score >= 0.7) return '#ef4444'
  if (score >= 0.5) return '#f97316'
  if (score >= 0.3) return '#eab308'
  return '#22c55e'
}

export function AccountNetworkMini({ accountId, automationScore }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const sigmaRef = useRef<any>(null)
  const router = useRouter()
  const { data: edges, isLoading } = useAccountEdges(accountId)

  useEffect(() => {
    const container = containerRef.current
    if (!container || !edges || edges.length === 0) return
    if (typeof window === 'undefined') return

    const graph = new MultiGraph({ multi: true })

    // Add center node
    graph.addNode(accountId, {
      label: accountId.slice(0, 12),
      x: 0,
      y: 0,
      size: 10,
      color: nodeColor(automationScore),
    })

    // Add neighbor nodes and edges
    const neighbors = new Set<string>()
    for (const edge of edges) {
      const neighborId =
        edge.source_platform_author_id === accountId
          ? edge.target_platform_author_id
          : edge.source_platform_author_id

      if (!neighbors.has(neighborId)) {
        neighbors.add(neighborId)
        graph.addNode(neighborId, {
          label: neighborId.slice(0, 12),
          x: Math.random() * 100 - 50,
          y: Math.random() * 100 - 50,
          size: 5,
          color: '#6b7280',
        })
      }

      const edgeType = edge.edge_type as EdgeType
      graph.addEdge(
        edge.source_platform_author_id,
        edge.target_platform_author_id,
        {
          type: 'line',
          color: EDGE_COLOR_MAP[edgeType] ?? '#374151',
          size: (EDGE_THICKNESS_MAP[edgeType] ?? 2) * 0.75,
        },
      )
    }

    if (graph.order > 1) {
      forceAtlas2.assign(graph, { iterations: 80 })
    }

    let renderer: any = null
    let cancelled = false
    ;(async () => {
      try {
        const { default: Sigma } = await import('sigma')
        if (cancelled || !container.isConnected) return
        // Sigma needs non-zero container dimensions
        if (container.clientWidth === 0 || container.clientHeight === 0) {
          console.warn('AccountNetworkMini: container has zero dimensions, retrying in 200ms')
          await new Promise(r => setTimeout(r, 200))
          if (cancelled || !container.isConnected) return
        }
        renderer = new Sigma(graph, container, {
          renderEdgeLabels: false,
          defaultEdgeType: 'line',
          defaultEdgeColor: '#374151',
          labelColor: { color: '#9ca3af' },
          labelSize: 9,
          labelRenderedSizeThreshold: 6,
          allowInvalidContainer: true,
        })

        renderer.on('clickNode', ({ node }: { node: string }) => {
          if (node !== accountId) {
            router.push(`/accounts/${node}` as any)
          }
        })

        sigmaRef.current = renderer
      } catch (err) {
        console.error('AccountNetworkMini: Sigma initialization failed', err)
      }
    })()

    return () => {
      cancelled = true
      renderer?.kill()
      sigmaRef.current = null
    }
  }, [accountId, automationScore, edges, router])

  if (isLoading) {
    return (
      <div className="rounded-xl bg-gray-900 border border-gray-800 p-5">
        <h2 className="text-sm font-medium text-gray-400 mb-3">Network Neighborhood</h2>
        <div className="h-64 animate-pulse rounded bg-gray-800" />
      </div>
    )
  }

  if (!edges || edges.length === 0) {
    return (
      <div className="rounded-xl bg-gray-900 border border-gray-800 p-5">
        <h2 className="text-sm font-medium text-gray-400 mb-3">Network Neighborhood</h2>
        <p className="text-sm text-gray-500">No edges found for this account.</p>
      </div>
    )
  }

  return (
    <div className="rounded-xl bg-gray-900 border border-gray-800 p-5">
      <h2 className="text-sm font-medium text-gray-400 mb-3">Network Neighborhood</h2>
      <div
        ref={containerRef}
        className="h-64 w-full rounded"
        style={{ backgroundColor: '#030712' }}
      />
      <p className="mt-2 text-xs text-gray-600">
        {edges.length} edges to {new Set(edges.flatMap(e => [e.source_platform_author_id, e.target_platform_author_id])).size - 1} neighbors
      </p>
    </div>
  )
}
