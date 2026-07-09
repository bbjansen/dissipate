'use client';

import type { WorkspaceProfile } from './hooks/use-workspaces';
import { formatDate, layoutLabel } from './workspace-browser.util';

interface WorkspaceDashboardCardProps {
  workspace: WorkspaceProfile;
  onOpen: () => void;
  onDelete: () => void;
  isDeleting: boolean;
}

export function WorkspaceDashboardCard({
  workspace,
  onOpen,
  onDelete,
  isDeleting,
}: WorkspaceDashboardCardProps) {
  // layout_data is an untyped JSON blob; `?? []` only guards null/undefined, so
  // a malformed `tags` (string/object) would slip through the `as string[]` cast
  // and blow up on `.slice`/`.length`. Validate the runtime type instead.
  const tags = Array.isArray(workspace.layout_data?.tags)
    ? (workspace.layout_data.tags as string[])
    : [];
  const description =
    typeof workspace.layout_data?.description === 'string' ? workspace.layout_data.description : '';

  return (
    <div className="group relative rounded-xl border border-border/60 bg-white/[0.02] p-4 transition-all hover:bg-white/[0.04] hover:border-gray-700/60">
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
