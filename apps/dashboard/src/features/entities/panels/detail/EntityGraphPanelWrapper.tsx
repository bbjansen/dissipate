'use client'

import dynamic from 'next/dynamic'
import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace'
import { useEntityDetailContext } from '@/features/entities/EntityDetailContext'

const EntityCoOccurrenceGraph = dynamic(
  () => import('@/features/entities/EntityCoOccurrenceGraph').then((m) => m.EntityCoOccurrenceGraph),
  { ssr: false },
)

export function EntityGraphPanelWrapper(_props: IDockviewPanelProps) {
  const { entityId, entity, coOccurrences } = useEntityDetailContext()

  if (!entity || !coOccurrences || coOccurrences.length === 0) {
    return (
      <PanelShell className="!p-0">
        <div className="flex h-full items-center justify-center text-xs text-content-muted">
          No co-occurrence data to visualize
        </div>
      </PanelShell>
    )
  }

  return (
    <PanelShell className="!p-0">
      <EntityCoOccurrenceGraph
        entityId={entityId}
        entityName={entity.name}
        entityType={entity.entity_type ?? entity.type ?? ''}
        coOccurrences={coOccurrences}
      />
    </PanelShell>
  )
}
