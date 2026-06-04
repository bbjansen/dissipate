'use client';

import { useState } from 'react';
import {
  useDeleteWorkspace,
  useSaveWorkspace,
  useWorkspaceList,
  type WorkspaceProfile,
} from './hooks/use-workspaces';
import { useGlobalProfiles } from './use-global-profiles.hook';
import { WorkspaceBrowserHeader, WorkspaceBrowserLoadingState } from './workspace-browser-header';
import { WorkspaceBrowserEmptyState } from './workspace-browser-empty-state';
import { CustomDashboardsSection, PageProfilesSection } from './workspace-browser-sections';
import { WorkspaceCreateDialog } from './workspace-create-dialog';
import { WorkspaceDeleteConfirmDialog } from './workspace-delete-confirm-dialog';

interface Props {
  onOpen: (workspace: WorkspaceProfile) => void;
}

export function WorkspaceBrowser({ onOpen }: Props) {
  const { workspaces, isLoading } = useWorkspaceList();
  const { grouped: globalProfiles, count: globalProfileCount } = useGlobalProfiles();
  const saveWorkspace = useSaveWorkspace();
  const deleteWorkspace = useDeleteWorkspace();
  const [showCreate, setShowCreate] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState<WorkspaceProfile | null>(null);

  const handleConfirmDelete = async () => {
    if (!confirmDeleteTarget) return;
    const id = confirmDeleteTarget.id;
    setDeletingId(id);
    setConfirmDeleteTarget(null);
    try {
      await deleteWorkspace.mutateAsync(id);
    } finally {
      setDeletingId(null);
    }
  };

  const handleCreateBlank = async (name: string) => {
    setShowCreate(false);
    const created = await saveWorkspace.mutateAsync({ name, layout_data: {} });
    onOpen(created);
  };

  const handleCreateFromPreset = async (name: string, presetKey: string) => {
    setShowCreate(false);
    const created = await saveWorkspace.mutateAsync({
      name,
      layout_data: { preset: presetKey },
    });
    onOpen(created);
  };

  if (isLoading) {
    return <WorkspaceBrowserLoadingState />;
  }

  return (
    <div className="flex h-full flex-col">
      <WorkspaceBrowserHeader
        count={workspaces.length}
        onNewDashboard={() => setShowCreate(true)}
      />

      <div className="flex-1 overflow-auto p-6">
        {workspaces.length === 0 && globalProfileCount === 0 ? (
          <WorkspaceBrowserEmptyState onCreateNew={() => setShowCreate(true)} />
        ) : (
          <div className="space-y-8">
            <CustomDashboardsSection
              workspaces={workspaces}
              deletingId={deletingId}
              onOpen={onOpen}
              onRequestDelete={setConfirmDeleteTarget}
            />
            <PageProfilesSection globalProfiles={globalProfiles} count={globalProfileCount} />
          </div>
        )}
      </div>

      {showCreate && (
        <WorkspaceCreateDialog
          onCancel={() => setShowCreate(false)}
          onCreateBlank={handleCreateBlank}
          onCreateFromPreset={handleCreateFromPreset}
        />
      )}

      {confirmDeleteTarget && (
        <WorkspaceDeleteConfirmDialog
          name={confirmDeleteTarget.name}
          onConfirm={handleConfirmDelete}
          onCancel={() => setConfirmDeleteTarget(null)}
          isDeleting={deletingId === confirmDeleteTarget.id}
        />
      )}
    </div>
  );
}
