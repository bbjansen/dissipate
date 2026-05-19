'use client'

import { useParams, useRouter } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import type { WorkspaceConfig } from '@/shared/components/DockviewWorkspace'
import {
  WORKSPACE_PANELS,
  WORKSPACE_PRESETS,
  buildWorkspacePreset,
} from '@/features/workspace/workspace.workspace'
import { allPanelComponents as panelComponents } from '@/shared/workspace/panel-registry'
import { useUpdateWorkspace, type WorkspaceProfile } from '@/features/workspace/hooks/useWorkspaces'
import { useQuery } from '@tanstack/react-query'
import { apiClient } from '@/shared/api/api.client'

function EditModeActions({
  name,
  onNameChange,
  onSave,
  onBack,
  isSaving,
}: {
  name: string
  onNameChange: (name: string) => void
  onSave: () => void
  onBack: () => void
  isSaving: boolean
}) {
  return (
    <div className="flex items-center gap-2">
      <input
        type="text"
        value={name}
        onChange={e => onNameChange(e.target.value)}
        className="rounded-md border border-border bg-white/[0.03] px-2 py-1 text-xs text-content outline-none focus:border-cyan-500/40"
        placeholder="Dashboard name"
      />
      <button
        onClick={onSave}
        disabled={isSaving || !name.trim()}
        className="rounded-lg bg-cyan-600/80 px-3 py-1.5 text-[10px] font-medium text-content transition-colors hover:bg-cyan-500/80 disabled:opacity-40"
      >
        {isSaving ? 'Saving...' : 'Save'}
      </button>
      <button
        onClick={onBack}
        className="rounded-lg border border-border/50 px-3 py-1.5 text-[10px] font-medium text-content-secondary transition-colors hover:bg-white/[0.04] hover:text-content"
      >
        Back
      </button>
    </div>
  )
}

export default function WorkspaceDetailPage() {
  const params = useParams()
  const router = useRouter()
  const id = params.id as string

  const { data: workspace, isLoading, isError } = useQuery<WorkspaceProfile>({
    queryKey: ['workspace', id],
    queryFn: () => apiClient<WorkspaceProfile>(`/layout-profiles/${id}`),
    enabled: !!id,
  })

  const updateWorkspace = useUpdateWorkspace()
  const [editName, setEditName] = useState('')

  useEffect(() => {
    if (workspace?.name) setEditName(workspace.name)
  }, [workspace?.name])

  const [DockviewWorkspace, setDockviewWorkspace] = useState<
    typeof import('@/shared/components/DockviewWorkspace').DockviewWorkspace | null
  >(null)

  useEffect(() => {
    let cancelled = false
    import('@/shared/components/DockviewWorkspace').then(mod => {
      if (!cancelled) setDockviewWorkspace(() => mod.DockviewWorkspace)
    })
    return () => { cancelled = true }
  }, [])

  const handleSave = useCallback(() => {
    if (!workspace || !editName.trim()) return
    updateWorkspace.mutate({
      id: workspace.id,
      name: editName.trim(),
      layout_data: workspace.layout_data ?? {},
    })
  }, [workspace, editName, updateWorkspace])

  const handleBack = useCallback(() => {
    router.push('/workspace')
  }, [router])

  if (isLoading || !DockviewWorkspace) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="flex items-center gap-3 text-xs text-content-muted">
          <svg className="h-5 w-5 animate-spin text-cyan-500" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          Loading workspace...
        </div>
      </div>
    )
  }

  if (isError || !workspace) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-center">
          <p className="text-xs text-red-400">Workspace not found</p>
          <button onClick={handleBack} className="mt-2 text-xs text-content-secondary hover:text-content">
            Back to workspaces
          </button>
        </div>
      </div>
    )
  }

  const defaultPreset = (workspace.layout_data as Record<string, unknown>)?.preset as string ?? 'default'

  const workspaceConfig: WorkspaceConfig = {
    pageId: `workspace-${workspace.id}`,
    title: workspace.name,
    subtitle: 'Custom dashboard',
    components: panelComponents,
    panels: WORKSPACE_PANELS,
    presets: WORKSPACE_PRESETS,
    buildPreset: buildWorkspacePreset,
    defaultPreset,
  }

  return (
    <DockviewWorkspace
      config={workspaceConfig}
      actions={
        <EditModeActions
          name={editName}
          onNameChange={setEditName}
          onSave={handleSave}
          onBack={handleBack}
          isSaving={updateWorkspace.isPending}
        />
      }
    />
  )
}
