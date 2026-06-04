'use client';

import { useRouter } from 'next/navigation';
import { AuthGate } from '@/shared/components/AuthGate';
import { useCallback } from 'react';
import { WorkspaceBrowser } from '@/features/workspace/WorkspaceBrowser';
import type { WorkspaceProfile } from '@/features/workspace/hooks/useWorkspaces';

export default function WorkspacePage() {
  const router = useRouter();

  const handleOpen = useCallback(
    (workspace: WorkspaceProfile) => {
      router.push(`/workspace/${workspace.id}`);
    },
    [router]
  );

  return (
    <AuthGate feature="Workspace" preview="Create custom dashboards tailored to your workflow">
      <WorkspaceBrowser onOpen={handleOpen} />
    </AuthGate>
  );
}
