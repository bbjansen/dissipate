'use client'

import { useRouter } from 'next/navigation'
import { useCallback } from 'react'
import { WorkspaceBrowser } from '@/features/workspace/WorkspaceBrowser'
import type { WorkspaceProfile } from '@/features/workspace/hooks/useWorkspaces'

export default function WorkspacePage() {
  const router = useRouter()

  const handleOpen = useCallback((workspace: WorkspaceProfile) => {
    router.push(`/workspace/${workspace.id}`)
  }, [router])

  return <WorkspaceBrowser onOpen={handleOpen} />
}
