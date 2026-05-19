'use client'

import { useCallback, useEffect, useState } from 'react'
import type { WorkspaceConfig } from '@/shared/components/DockviewWorkspace'
import {
  WORKSPACE_PANELS,
  WORKSPACE_PRESETS,
  buildWorkspacePreset,
} from '@/features/workspace/workspace.workspace'
import { panelComponents } from '@/features/workspace/WorkspacePanelWrappers'
import { WorkspaceBrowser } from '@/features/workspace/WorkspaceBrowser'
import {
  useUpdateWorkspace,
  type WorkspaceProfile,
} from '@/features/workspace/hooks/useWorkspaces'

// ---------------------------------------------------------------------------
// Edit mode header actions
// ---------------------------------------------------------------------------

function EditModeActions({
  name,
  onNameChange,
  onSave,
  onClose,
  isSaving,
}: {
  name: string
  onNameChange: (name: string) => void
  onSave: () => void
  onClose: () => void
  isSaving: boolean
}) {
  return (
    <div className="flex items-center gap-2">
      <input
        type="text"
        value={name}
        onChange={e => onNameChange(e.target.value)}
        className="rounded-md border border-gray-800 bg-white/[0.03] px-2 py-0.5 text-xs text-gray-200 outline-none focus:border-cyan-500/40 w-48"
      />
      <button
        onClick={onSave}
        disabled={isSaving || !name.trim()}
        className="rounded-md bg-cyan-500/10 px-3 py-1 text-[10px] font-medium text-cyan-400 transition-colors hover:bg-cyan-500/20 disabled:opacity-30"
      >
        {isSaving ? 'Saving...' : 'Save'}
      </button>
      <button
        onClick={onClose}
        className="rounded-md px-2 py-1 text-[10px] text-gray-500 transition-colors hover:bg-white/[0.04] hover:text-gray-300"
        title="Close dashboard"
      >
        <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function WorkspacePage() {
  const [activeWorkspace, setActiveWorkspace] = useState<WorkspaceProfile | null>(null)
  const [editName, setEditName] = useState('')
  const updateWorkspace = useUpdateWorkspace()

  const [DockviewWorkspace, setDockviewWorkspace] = useState<
    typeof import('@/shared/components/DockviewWorkspace').DockviewWorkspace | null
  >(null)

  // Lazy-load DockviewWorkspace (SSR-safe)
  useEffect(() => {
    let cancelled = false
    import('@/shared/components/DockviewWorkspace').then(mod => {
      if (!cancelled) setDockviewWorkspace(() => mod.DockviewWorkspace)
    })
    return () => { cancelled = true }
  }, [])

  const handleOpen = useCallback((workspace: WorkspaceProfile) => {
    setActiveWorkspace(workspace)
    setEditName(workspace.name)
  }, [])

  const handleClose = useCallback(() => {
    setActiveWorkspace(null)
    setEditName('')
  }, [])

  const handleSave = useCallback(() => {
    if (!activeWorkspace || !editName.trim()) return
    updateWorkspace.mutate({
      id: activeWorkspace.id,
      name: editName.trim(),
      layout_data: activeWorkspace.layout_data ?? {},
    })
  }, [activeWorkspace, editName, updateWorkspace])

  // Browse mode
  if (!activeWorkspace) {
    return <WorkspaceBrowser onOpen={handleOpen} />
  }

  // Edit mode - waiting for DockviewWorkspace to load
  if (!DockviewWorkspace) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="flex items-center gap-3 text-xs text-gray-500">
          <svg className="h-5 w-5 animate-spin text-cyan-500" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          Loading workspace...
        </div>
      </div>
    )
  }

  // Determine default preset from stored workspace data
  const defaultPreset = (activeWorkspace.layout_data as any)?.preset ?? 'default'

  const workspaceConfig: WorkspaceConfig = {
    pageId: `workspace-${activeWorkspace.id}`,
    title: activeWorkspace.name,
    subtitle: 'Custom dashboard',
    components: panelComponents,
    panels: WORKSPACE_PANELS,
    presets: WORKSPACE_PRESETS,
    buildPreset: buildWorkspacePreset,
    defaultPreset,
    actions: (
      <EditModeActions
        name={editName}
        onNameChange={setEditName}
        onSave={handleSave}
        onClose={handleClose}
        isSaving={updateWorkspace.isPending}
      />
    ),
  }

  return <DockviewWorkspace config={workspaceConfig} />
}
