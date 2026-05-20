'use client'

import { type ReactNode } from 'react'
import { usePanelEntityId } from '@/shared/hooks/usePanelEntityId'
import { PanelIdPrompt } from '@/shared/components/PanelIdPrompt'

interface DetailPanelWrapperProps {
  label: string
  placeholder?: string
  children: (entityId: string, clearId: () => void) => ReactNode
}

/**
 * Generic wrapper for detail panels in the universal workspace.
 * Shows a paste-ID prompt until the user provides an ID,
 * then renders the children with that ID.
 * Includes a small "change" button to pick a different ID.
 */
export function DetailPanelWrapper({ label, placeholder, children }: DetailPanelWrapperProps) {
  const { entityId, submitId, clearId } = usePanelEntityId()

  if (!entityId) {
    return <PanelIdPrompt label={label} placeholder={placeholder} onSubmit={submitId} />
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 items-center justify-between border-b border-border px-3 py-1">
        <span className="truncate text-[10px] font-mono text-content-muted">{entityId}</span>
        <button
          type="button"
          onClick={clearId}
          className="ml-2 shrink-0 rounded px-1.5 py-0.5 text-[10px] text-content-muted transition-colors hover:bg-white/[0.06] hover:text-content-secondary"
        >
          Change
        </button>
      </div>
      <div className="min-h-0 flex-1">
        {children(entityId, clearId)}
      </div>
    </div>
  )
}
