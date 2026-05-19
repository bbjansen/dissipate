'use client'

import dynamic from 'next/dynamic'
import { PanelShell } from '@/shared/components/PanelShell'
import { useOptionalContext } from '@/shared/hooks/useOptionalContext'
import { EntityFilterContext } from '../EntityFilterContext'
import { useEntityGraph } from '../hooks/useEntities'
import type { PanelDataState } from '@/shared/components/PanelShell'

const EntityGraphInner = dynamic(
  () => import('../EntityGraph').then(m => m.EntityGraphInner),
  { ssr: false },
)

function useEntityGraphData(): PanelDataState<{ graphData: any }> {
  const ctx = useOptionalContext(EntityFilterContext)

  if (ctx) {
    return {
      data: !ctx.graphLoading && ctx.graphData ? { graphData: ctx.graphData } : undefined,
      isLoading: ctx.graphLoading,
      isEmpty: !ctx.graphLoading && !ctx.graphData,
      isError: false,
      retry: ctx.refetch,
    }
  }

  // eslint-disable-next-line react-hooks/rules-of-hooks
  const { data: graphData, isLoading } = useEntityGraph({ limit: 100 })

  return {
    data: !isLoading && graphData ? { graphData } : undefined,
    isLoading,
    isEmpty: !isLoading && !graphData,
    isError: false,
  }
}

export function EntityGraphPanel() {
  const state = useEntityGraphData()

  return (
    <PanelShell state={state} className="!p-0" emptyMessage="No graph data available">
      {({ graphData }) => <EntityGraphInner data={graphData} />}
    </PanelShell>
  )
}
