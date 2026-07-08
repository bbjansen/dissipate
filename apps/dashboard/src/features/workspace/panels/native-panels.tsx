'use client';

// Workspace-native panels for the universal ("custom dashboard") workspace.
// These four panels are referenced by WORKSPACE_PANELS / buildWorkspacePreset
// in features/workspace/workspace.workspace.ts and must be registered in the
// shared panel-registry so dockview can instantiate them. Each reuses an
// existing localStorage-backed or API-backed hook — no new data sources.

import { PanelShellBasic } from '@/shared/components/panel-shell';
import { LucideIcon } from '@/shared/components/lucide-icon';
import { useSavedViews } from '@/shared/hooks/use-saved-views.hook';
import { useBookmarks } from '@/shared/hooks/use-bookmarks.hook';
import { NativePanelEmptyState as EmptyState } from './native-panel-empty-state';
import { LayoutProfilesPanel } from './layout-profiles-panel';

export { LayoutProfilesPanel };

// ---------------------------------------------------------------------------
// Saved Views — filter configurations saved from investigation pages
// ---------------------------------------------------------------------------

export function SavedViewsPanel() {
  const { views, deleteView, loadView } = useSavedViews();

  if (views.length === 0) {
    return (
      <PanelShellBasic>
        <EmptyState
          icon="bookmark"
          message="No saved views yet. Save a filter configuration from any investigation page."
        />
      </PanelShellBasic>
    );
  }

  return (
    <PanelShellBasic>
      <ul className="flex flex-col gap-1.5">
        {views.map((view) => (
          <li
            key={view.id}
            className="group flex items-center gap-2 rounded-lg border border-border/60 bg-white/[0.02] px-3 py-2 transition-colors hover:border-border hover:bg-white/[0.04]"
          >
            <button
              type="button"
              onClick={() => loadView(view.id)}
              className="flex min-w-0 flex-1 items-center gap-2 text-left"
            >
              <LucideIcon name="filter" className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-medium text-content">{view.name}</span>
                <span className="block truncate text-[10px] font-mono text-content-muted">
                  {view.page}
                </span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => deleteView(view.id)}
              title="Delete view"
              className="rounded p-1 text-content-muted opacity-0 transition-all hover:bg-red-500/10 hover:text-red-400 group-hover:opacity-100"
            >
              <LucideIcon name="trash-2" className="h-3.5 w-3.5" />
            </button>
          </li>
        ))}
      </ul>
    </PanelShellBasic>
  );
}

// ---------------------------------------------------------------------------
// Bookmarked Campaigns — campaigns flagged for follow-up investigation
// ---------------------------------------------------------------------------

export function BookmarkedCampaignsPanel() {
  const { bookmarks, toggleBookmark } = useBookmarks();

  if (bookmarks.length === 0) {
    return (
      <PanelShellBasic>
        <EmptyState
          icon="star"
          message="No bookmarked campaigns. Star a campaign from its detail page to track it here."
        />
      </PanelShellBasic>
    );
  }

  return (
    <PanelShellBasic>
      <ul className="flex flex-col gap-1.5">
        {bookmarks.map((id) => (
          <li
            key={id}
            className="group flex items-center gap-2 rounded-lg border border-border/60 bg-white/[0.02] px-3 py-2 transition-colors hover:border-border hover:bg-white/[0.04]"
          >
            <a href={`/campaigns/${id}`} className="flex min-w-0 flex-1 items-center gap-2">
              <LucideIcon name="star" className="h-3.5 w-3.5 shrink-0 text-amber-400" />
              <span className="min-w-0 flex-1 truncate font-mono text-xs text-content">{id}</span>
            </a>
            <button
              type="button"
              onClick={() => toggleBookmark(id)}
              title="Remove bookmark"
              className="rounded p-1 text-content-muted opacity-0 transition-all hover:bg-red-500/10 hover:text-red-400 group-hover:opacity-100"
            >
              <LucideIcon name="x" className="h-3.5 w-3.5" />
            </button>
          </li>
        ))}
      </ul>
    </PanelShellBasic>
  );
}

// ---------------------------------------------------------------------------
// Keyboard Shortcuts — static quick reference for navigation and actions
// ---------------------------------------------------------------------------

const SHORTCUTS_REFERENCE: ReadonlyArray<{ label: string; description: string }> = [
  { label: 'g h', description: 'Go to Home' },
  { label: 'g c', description: 'Go to Campaigns' },
  { label: 'g a', description: 'Go to Accounts' },
  { label: 'g n', description: 'Go to Network' },
  { label: 'g e', description: 'Go to Entities' },
  { label: 'g l', description: 'Go to Alerts' },
  { label: 'g w', description: 'Go to Workspace' },
  { label: 'g r', description: 'Go to Reports' },
  { label: '⌘ K', description: 'Open command palette' },
  { label: '⌘ B', description: 'Open panel catalog' },
  { label: '?', description: 'Show keyboard shortcuts' },
  { label: 'Esc', description: 'Close any open modal or panel' },
];

export function KeyboardShortcutsPanel() {
  return (
    <PanelShellBasic>
      <ul className="flex flex-col gap-1">
        {SHORTCUTS_REFERENCE.map((s) => (
          <li
            key={s.label}
            className="flex items-center justify-between gap-3 rounded-md px-2 py-1.5 odd:bg-white/[0.02]"
          >
            <span className="text-xs text-content-secondary">{s.description}</span>
            <span className="flex shrink-0 items-center gap-0.5">
              {s.label.split(' ').map((key, i) => (
                <kbd
                  key={i}
                  className="inline-flex min-w-[20px] items-center justify-center rounded border border-border bg-surface-card-hover px-1.5 py-0.5 font-mono text-[10px] text-content"
                >
                  {key}
                </kbd>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </PanelShellBasic>
  );
}

// ---------------------------------------------------------------------------
// Registry map
// ---------------------------------------------------------------------------

export const workspaceNativePanelComponents: Record<string, React.FC> = {
  'saved-views': SavedViewsPanel,
  'bookmarked-campaigns': BookmarkedCampaignsPanel,
  'keyboard-shortcuts': KeyboardShortcutsPanel,
  'layout-profiles': LayoutProfilesPanel,
};
