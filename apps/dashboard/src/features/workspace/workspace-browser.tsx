/* eslint-disable @typescript-eslint/no-explicit-any, jsx-a11y/label-has-associated-control, jsx-a11y/no-autofocus, max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/shared/api/api.client';
import {
  useWorkspaceList,
  useSaveWorkspace,
  useDeleteWorkspace,
  type WorkspaceProfile,
} from './hooks/use-workspaces';
import { WORKSPACE_PRESETS } from './workspace.workspace';
import type { LayoutProfile } from '@/shared/hooks/use-layout-profiles.hook';

// ---------------------------------------------------------------------------
// Types for global profile fetching
// ---------------------------------------------------------------------------

interface LayoutProfilesResponse {
  user: LayoutProfile[];
  defaults: LayoutProfile[];
  shared: LayoutProfile[];
}

function useGlobalProfiles() {
  const { data, isLoading } = useQuery<LayoutProfilesResponse>({
    queryKey: ['layout-profiles', 'all-pages'],
    queryFn: () => apiClient<LayoutProfilesResponse>('/layout-profiles'),
    staleTime: 30_000,
  });

  // Filter out workspace profiles since those are shown in the main section
  const allProfiles = [
    ...(data?.user ?? []),
    ...(data?.defaults ?? []),
    ...(data?.shared ?? []),
  ].filter((p) => p.page !== 'workspace');

  // Deduplicate
  const seen = new Set<string>();
  const deduped = allProfiles.filter((p) => {
    if (seen.has(p.id)) return false;
    seen.add(p.id);
    return true;
  });

  // Group by page
  const grouped = deduped.reduce<Record<string, LayoutProfile[]>>((acc, p) => {
    const key = p.page;
    if (!acc[key]) acc[key] = [];
    acc[key].push(p);
    return acc;
  }, {});

  return { grouped, isLoading, count: deduped.length };
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface Props {
  onOpen: (workspace: WorkspaceProfile) => void;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

function panelCount(workspace: WorkspaceProfile): number {
  const ld = workspace.layout_data;
  if (!ld) return 0;
  if (ld.panels && typeof ld.panels === 'object') {
    if (Array.isArray(ld.panels)) return ld.panels.length;
    return Object.keys(ld.panels).length;
  }
  // Dockview serialized layout
  const dv = ld.dockview as any;
  if (dv?.panels) {
    if (Array.isArray(dv.panels)) return dv.panels.length;
    return Object.keys(dv.panels).length;
  }
  return 0;
}

function layoutLabel(workspace: WorkspaceProfile): string {
  const count = panelCount(workspace);
  if (count > 0) return `${count}-panel`;
  return workspace.layout_type ?? 'custom';
}

// ---------------------------------------------------------------------------
// Create dialog
// ---------------------------------------------------------------------------

function CreateDialog({
  onCancel,
  onCreateBlank,
  onCreateFromPreset,
}: {
  onCancel: () => void;
  onCreateBlank: (name: string) => void;
  onCreateFromPreset: (name: string, presetKey: string) => void;
}) {
  const [name, setName] = useState('');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-xl border border-border/60 bg-surface p-6 shadow-2xl">
        <h2 className="text-sm font-semibold text-content">New Dashboard</h2>
        <p className="mt-1 text-xs text-content-muted">
          Create a blank dashboard or start from a preset layout.
        </p>

        <div className="mt-4">
          <label className="text-[10px] font-medium uppercase tracking-wider text-content-muted">
            Name
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="My Investigation Board"
            autoFocus
            className="mt-1 w-full rounded-lg border border-border bg-white/[0.03] px-3 py-2 text-xs text-content placeholder:text-gray-700 outline-none focus:border-cyan-500/40 focus:ring-1 focus:ring-cyan-500/20"
          />
        </div>

        <div className="mt-5">
          <p className="text-[10px] font-medium uppercase tracking-wider text-content-muted mb-2">
            Start from preset
          </p>
          <div className="grid grid-cols-2 gap-2">
            {WORKSPACE_PRESETS.map((preset) => (
              <button
                key={preset.key}
                disabled={!name.trim()}
                onClick={() => onCreateFromPreset(name.trim(), preset.key)}
                className="group rounded-lg border border-border/60 bg-white/[0.02] px-3 py-2.5 text-left transition-all hover:bg-white/[0.04] hover:border-cyan-500/20 disabled:opacity-30 disabled:cursor-not-allowed"
              >
                <div className="flex items-center gap-2">
                  <svg
                    className="h-3.5 w-3.5 text-content-muted group-hover:text-cyan-400 transition-colors"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={1.5}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d={preset.icon} />
                  </svg>
                  <span className="text-xs font-medium text-content">{preset.name}</span>
                </div>
                <p className="mt-1 text-[10px] text-content-muted leading-relaxed">
                  {preset.description}
                </p>
              </button>
            ))}
          </div>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            onClick={onCancel}
            className="rounded-lg px-3 py-1.5 text-xs text-content-secondary transition-colors hover:bg-white/[0.04] hover:text-content"
          >
            Cancel
          </button>
          <button
            disabled={!name.trim()}
            onClick={() => onCreateBlank(name.trim())}
            className="rounded-lg bg-cyan-500/10 px-4 py-1.5 text-xs font-medium text-cyan-400 transition-colors hover:bg-cyan-500/20 disabled:opacity-30 disabled:cursor-not-allowed"
          >
            Create Blank
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Delete confirmation dialog
// ---------------------------------------------------------------------------

function DeleteConfirmDialog({
  name,
  onConfirm,
  onCancel,
  isDeleting,
}: {
  name: string;
  onConfirm: () => void;
  onCancel: () => void;
  isDeleting: boolean;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-xl border border-border/60 bg-surface p-5 shadow-2xl">
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-red-500/10 p-2">
            <svg
              className="h-5 w-5 text-red-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.5}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
              />
            </svg>
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-xs font-semibold text-content">Delete dashboard</h3>
            <p className="mt-1 text-xs text-content-muted leading-relaxed">
              Permanently delete <span className="font-medium text-content">{name}</span>? This
              action cannot be undone.
            </p>
          </div>
        </div>
        <div className="mt-4 flex items-center justify-end gap-2">
          <button
            onClick={onCancel}
            disabled={isDeleting}
            className="rounded-lg px-3 py-1.5 text-xs text-content-secondary transition-colors hover:bg-white/[0.04] hover:text-content disabled:opacity-30"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={isDeleting}
            className="rounded-lg bg-red-500/10 px-4 py-1.5 text-xs font-medium text-red-400 transition-colors hover:bg-red-500/20 disabled:opacity-30"
          >
            {isDeleting ? 'Deleting...' : 'Delete'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page profile card (for Global Profiles section)
// ---------------------------------------------------------------------------

const PAGE_COLORS: Record<string, { label: string; color: string; bg: string }> = {
  home: { label: 'Home', color: 'text-cyan-400', bg: 'bg-cyan-500/10' },
  campaigns: { label: 'Campaigns', color: 'text-blue-400', bg: 'bg-blue-500/10' },
  accounts: { label: 'Accounts', color: 'text-emerald-400', bg: 'bg-emerald-500/10' },
  network: { label: 'Network', color: 'text-purple-400', bg: 'bg-purple-500/10' },
  entities: { label: 'Entities', color: 'text-amber-400', bg: 'bg-amber-500/10' },
  alerts: { label: 'Alerts', color: 'text-red-400', bg: 'bg-red-500/10' },
  audit: { label: 'Audit', color: 'text-orange-400', bg: 'bg-orange-500/10' },
  activity: { label: 'Activity', color: 'text-indigo-400', bg: 'bg-indigo-500/10' },
};

function PageProfileCard({ profile }: { profile: LayoutProfile }) {
  const meta = PAGE_COLORS[profile.page] ?? {
    label: profile.page,
    color: 'text-content-secondary',
    bg: 'bg-gray-500/10',
  };
  return (
    <div className="flex items-center gap-3 rounded-lg bg-white/[0.02] px-3 py-2.5 transition-colors hover:bg-white/[0.04]">
      <span
        className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${meta.bg} ${meta.color}`}
      >
        {meta.label.slice(0, 3)}
      </span>
      <div className="flex-1 min-w-0">
        <span className="text-xs font-medium text-content truncate block">{profile.name}</span>
        <span className="text-[10px] text-content-muted font-mono">
          {profile.is_default ? 'Active' : profile.is_shared ? 'Shared' : 'Saved'} &middot;{' '}
          {formatDate(profile.created_at)}
        </span>
      </div>
      {profile.is_shared && (
        <svg
          className="h-3 w-3 text-content-muted shrink-0"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M7.217 10.907a2.25 2.25 0 100 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186l9.566-5.314m-9.566 7.5l9.566 5.314m0 0a2.25 2.25 0 103.935 2.186 2.25 2.25 0 00-3.935-2.186zm0-12.814a2.25 2.25 0 103.933-2.185 2.25 2.25 0 00-3.933 2.185z"
          />
        </svg>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Dashboard card
// ---------------------------------------------------------------------------

function DashboardCard({
  workspace,
  onOpen,
  onDelete,
  isDeleting,
}: {
  workspace: WorkspaceProfile;
  onOpen: () => void;
  onDelete: () => void;
  isDeleting: boolean;
}) {
  const tags = (workspace.layout_data?.tags as string[]) ?? [];
  const description = (workspace.layout_data?.description as string) ?? '';

  return (
    <div className="group relative rounded-xl border border-border/60 bg-white/[0.02] p-4 transition-all hover:bg-white/[0.04] hover:border-gray-700/60">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="text-xs font-semibold text-content truncate">{workspace.name}</h3>
          {description && (
            <p className="mt-0.5 text-[10px] text-content-muted line-clamp-2 leading-relaxed">
              {description}
            </p>
          )}
        </div>
        {workspace.is_shared && (
          <span className="shrink-0 rounded-full bg-purple-500/10 px-2 py-0.5 text-[9px] font-bold text-purple-400 uppercase tracking-wider">
            Shared
          </span>
        )}
      </div>

      {/* Layout type badge */}
      <div className="mt-3 flex items-center gap-2">
        <span className="inline-flex items-center gap-1 rounded-md bg-white/[0.04] px-2 py-0.5 text-[10px] font-mono text-content-secondary">
          <svg
            className="h-2.5 w-2.5"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6z"
            />
          </svg>
          {layoutLabel(workspace)}
        </span>
        <span className="text-[10px] text-content-muted font-mono">
          {formatDate(workspace.created_at)}
        </span>
      </div>

      {/* Tags */}
      {tags.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1">
          {tags.slice(0, 4).map((tag) => (
            <span
              key={tag}
              className="rounded bg-cyan-500/10 px-1.5 py-0.5 text-[9px] font-medium text-cyan-400"
            >
              {tag}
            </span>
          ))}
          {tags.length > 4 && (
            <span className="text-[9px] text-content-muted">+{tags.length - 4}</span>
          )}
        </div>
      )}

      {/* Actions */}
      <div className="mt-3 flex items-center gap-2 pt-2 border-t border-border/40">
        <button
          onClick={onOpen}
          className="flex-1 rounded-lg bg-cyan-500/10 py-1.5 text-[10px] font-medium text-cyan-400 transition-colors hover:bg-cyan-500/20"
        >
          Open
        </button>
        <button
          onClick={onDelete}
          disabled={isDeleting}
          className="rounded-lg px-3 py-1.5 text-[10px] text-content-muted transition-colors hover:bg-red-500/10 hover:text-red-400 disabled:opacity-30"
        >
          {isDeleting ? '...' : 'Delete'}
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Empty state
// ---------------------------------------------------------------------------

function EmptyState({ onCreateNew }: { onCreateNew: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center">
      <div className="rounded-2xl bg-white/[0.02] p-6 border border-border/40">
        <svg
          className="mx-auto h-12 w-12 text-gray-700"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={0.75}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z"
          />
        </svg>
        <h3 className="mt-4 text-sm font-semibold text-content">
          Create your first custom dashboard
        </h3>
        <p className="mt-1.5 max-w-sm text-xs text-content-muted leading-relaxed">
          Compose any combination of widgets from across the platform into your own investigation
          workspace.
        </p>
        <button
          onClick={onCreateNew}
          className="mt-5 rounded-lg bg-cyan-500/10 px-5 py-2 text-xs font-medium text-cyan-400 transition-colors hover:bg-cyan-500/20"
        >
          New Dashboard
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function WorkspaceBrowser({ onOpen }: Props) {
  const { workspaces, isLoading } = useWorkspaceList();
  const { grouped: globalProfiles, count: globalProfileCount } = useGlobalProfiles();
  const saveWorkspace = useSaveWorkspace();
  const deleteWorkspace = useDeleteWorkspace();
  const [showCreate, setShowCreate] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState<WorkspaceProfile | null>(null);

  const handleRequestDelete = (workspace: WorkspaceProfile) => {
    setConfirmDeleteTarget(workspace);
  };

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

  // Loading state
  if (isLoading) {
    return (
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between border-b border-border/40 px-6 py-4">
          <div>
            <div className="h-5 w-48 animate-pulse rounded bg-gray-800" />
            <div className="mt-1.5 h-3 w-80 animate-pulse rounded bg-gray-800/50" />
          </div>
          <div className="h-8 w-32 animate-pulse rounded-lg bg-gray-800" />
        </div>
        <div className="flex-1 overflow-auto p-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="h-44 animate-pulse rounded-xl border border-border/40 bg-white/[0.01]"
                style={{ animationDelay: `${i * 100}ms` }}
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex shrink-0 items-center justify-between border-b border-border/40 px-6 py-4">
        <div>
          <h1 className="text-sm font-semibold text-content uppercase tracking-wide">
            Custom Dashboards
          </h1>
          <p className="mt-0.5 text-xs text-content-muted">
            {workspaces.length === 0
              ? 'Build custom investigation dashboards from any platform widget'
              : `${workspaces.length} dashboard${workspaces.length !== 1 ? 's' : ''}`}
          </p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="flex items-center gap-1.5 rounded-lg bg-cyan-500/10 px-4 py-2 text-xs font-medium text-cyan-400 transition-colors hover:bg-cyan-500/20"
        >
          <svg
            className="h-3.5 w-3.5"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
          </svg>
          New Dashboard
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto p-6">
        {workspaces.length === 0 && globalProfileCount === 0 ? (
          <EmptyState onCreateNew={() => setShowCreate(true)} />
        ) : (
          <div className="space-y-8">
            {/* Custom Dashboards section */}
            {workspaces.length > 0 && (
              <section>
                <h2 className="mb-3 text-[10px] font-semibold uppercase tracking-wider text-content-muted">
                  Custom Dashboards
                  <span className="ml-1.5 text-content-muted">({workspaces.length})</span>
                </h2>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {workspaces.map((ws) => (
                    <DashboardCard
                      key={ws.id}
                      workspace={ws}
                      onOpen={() => onOpen(ws)}
                      onDelete={() => handleRequestDelete(ws)}
                      isDeleting={deletingId === ws.id}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* Global Profiles section -- profiles from other pages */}
            {globalProfileCount > 0 && (
              <section>
                <h2 className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-content-muted">
                  Page Profiles
                  <span className="ml-1.5 text-content-muted">({globalProfileCount})</span>
                </h2>
                <p className="mb-3 text-[10px] text-content-muted">
                  Saved layout profiles from other pages across the platform.
                </p>
                <div className="space-y-4">
                  {Object.entries(globalProfiles)
                    .sort(([a], [b]) => a.localeCompare(b))
                    .map(([page, profiles]) => {
                      const meta = PAGE_COLORS[page] ?? {
                        label: page,
                        color: 'text-content-secondary',
                        bg: 'bg-gray-500/10',
                      };
                      return (
                        <div key={page}>
                          <h3
                            className={`mb-1.5 text-[10px] font-medium uppercase tracking-wider ${meta.color}`}
                          >
                            {meta.label}
                            <span className="ml-1 text-content-muted">({profiles.length})</span>
                          </h3>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                            {profiles.map((p) => (
                              <PageProfileCard key={p.id} profile={p} />
                            ))}
                          </div>
                        </div>
                      );
                    })}
                </div>
              </section>
            )}
          </div>
        )}
      </div>

      {/* Create dialog */}
      {showCreate && (
        <CreateDialog
          onCancel={() => setShowCreate(false)}
          onCreateBlank={handleCreateBlank}
          onCreateFromPreset={handleCreateFromPreset}
        />
      )}

      {/* Delete confirmation dialog */}
      {confirmDeleteTarget && (
        <DeleteConfirmDialog
          name={confirmDeleteTarget.name}
          onConfirm={handleConfirmDelete}
          onCancel={() => setConfirmDeleteTarget(null)}
          isDeleting={deletingId === confirmDeleteTarget.id}
        />
      )}
    </div>
  );
}
