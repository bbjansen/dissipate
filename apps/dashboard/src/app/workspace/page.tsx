'use client';

import { useRouter } from 'next/navigation';
import { AuthGate } from '@/shared/components/auth-gate';
import { useCallback } from 'react';
import { WorkspaceBrowser } from '@/features/workspace/workspace-browser';
import type { WorkspaceProfile } from '@/features/workspace/hooks/use-workspaces';

export default function WorkspacePage() {
  const router = useRouter();

  const handleOpen = useCallback(
    (workspace: WorkspaceProfile) => {
      router.push(`/workspace/${workspace.id}`);
    },
    [router]
  );

  return (
    <AuthGate requires="x-account" feature="Workspace" preview="Create custom dashboards tailored to your workflow">
      <WorkspaceBrowser onOpen={handleOpen} />
    </AuthGate>
  );
}
