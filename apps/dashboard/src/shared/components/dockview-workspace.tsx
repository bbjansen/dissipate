/* eslint-disable @typescript-eslint/no-explicit-any, max-lines, react-hooks/globals, react-hooks/refs -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DockviewReact,
  type DockviewApi,
  type DockviewReadyEvent,
  type IDockviewPanelProps,
  type IDockviewPanelHeaderProps,
  type IDockviewHeaderActionsProps,
  type IWatermarkPanelProps,
} from 'dockview-react';
import { useAuthStore } from '@/shared/stores/auth.store';
import { AuthGate } from '@/shared/components/auth-gate';
import { useLayoutProfiles } from '@/shared/hooks/use-layout-profiles.hook';
import { LayoutProfileSwitcher } from '@/shared/components/layout-profile-switcher';
import {
  PanelCatalogDrawer,
  type PanelDefinition,
  type LayoutPresetDefinition,
} from '@/shared/components/panel-catalog-drawer';

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

export type { PanelDefinition, LayoutPresetDefinition };
export type { IDockviewPanelProps };

export interface WorkspaceConfig {
  pageId: string;
  title: string;
  subtitle?: string;
  components: Record<string, React.FC<IDockviewPanelProps>>;
  panels: PanelDefinition[];
  presets: LayoutPresetDefinition[];
  buildPreset: (api: DockviewApi, presetKey: string) => void;
  defaultPreset: string;
  /** Back navigation link (shows ← arrow before title) */
  backHref?: string;
}

// ---------------------------------------------------------------------------
// Panel shell — re-export from dedicated module
// ---------------------------------------------------------------------------

export { PanelShellBasic as PanelShell } from './panel-shell';
export { PanelShell as PanelShellV2 } from './panel-shell';
export type { PanelDataState } from './panel-shell';

// ---------------------------------------------------------------------------
// Storage
// ---------------------------------------------------------------------------

function storageKey(pageId: string): string {
  return `dissipate:dockview_layout:${pageId}`;
}

function saveToStorage(pageId: string, api: DockviewApi) {
  try {
    localStorage.setItem(storageKey(pageId), JSON.stringify(api.toJSON()));
  } catch {
    /* full */
  }
}

function loadFromStorage(pageId: string): object | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(storageKey(pageId));
    if (raw) return JSON.parse(raw);
  } catch {
    /* corrupted */
  }
  return null;
}

// ---------------------------------------------------------------------------
// Layout validation — strip orphaned panels instead of resetting entire layout
// ---------------------------------------------------------------------------

function extractPanelIds(node: any): string[] {
  const ids: string[] = [];
  if (!node) return ids;
  if (node.type === 'leaf' && Array.isArray(node.data?.views)) {
    for (const view of node.data.views) {
      if (view.id) ids.push(view.id);
    }
  }
  if (Array.isArray(node.data)) {
    for (const child of node.data) ids.push(...extractPanelIds(child));
  }
  if (node.data?.root) ids.push(...extractPanelIds(node.data.root));
  if (Array.isArray(node.children)) {
    for (const child of node.children) ids.push(...extractPanelIds(child));
  }
  return ids;
}

function stripOrphanedPanels(layout: any, validIds: Set<string>): any {
  const stripped = JSON.parse(JSON.stringify(layout));

  function cleanNode(node: any): boolean {
    if (node.type === 'leaf' && Array.isArray(node.data?.views)) {
      node.data.views = node.data.views.filter((v: any) => validIds.has(v.id));
      if (node.data.activeView && !validIds.has(node.data.activeView)) {
        node.data.activeView = node.data.views[0]?.id ?? null;
      }
      return node.data.views.length > 0;
    }
    if (Array.isArray(node.data)) {
      node.data = node.data.filter((child: any) => cleanNode(child));
      return node.data.length > 0;
    }
    return true;
  }

  if (!stripped.grid?.root) return null;
  const hasContent = cleanNode(stripped.grid.root);
  if (!hasContent) return null;

  if (stripped.panels) {
    stripped.panels = Object.fromEntries(
      Object.entries(stripped.panels).filter(([id]) => validIds.has(id))
    );
  }

  return stripped;
}

function validateAndCleanLayout(
  layout: object,
  components: Record<string, unknown>
): object | null {
  const panelIds = extractPanelIds((layout as any)?.grid?.root);
  const validIds = new Set(Object.keys(components));
  const orphaned = panelIds.filter((id) => !validIds.has(id));

  if (orphaned.length === 0) return layout;

  console.warn('[DockviewWorkspace] Stripping orphaned panels from saved layout:', orphaned);
  return stripOrphanedPanels(layout, validIds);
}

// ---------------------------------------------------------------------------
// Tab
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Group header actions — maximize, float, lock buttons on each panel group
// ---------------------------------------------------------------------------

function GroupActions(props: IDockviewHeaderActionsProps) {
  const handleFloat = useCallback(() => {
    const group = props.group;
    if (group) {
      props.containerApi.addFloatingGroup(group, { width: 500, height: 400 });
    }
  }, [props.group, props.containerApi]);

  const handleMaximize = useCallback(() => {
    if (props.api.isMaximized()) {
      props.api.exitMaximized();
    } else {
      props.api.maximize();
    }
  }, [props.api]);

  return (
    <div className="flex items-center gap-0.5 pr-1">
      <button
        type="button"
        title="Float panel"
        onClick={handleFloat}
        className="rounded p-0.5 text-content-muted transition-colors hover:bg-white/[0.06] hover:text-content-secondary"
      >
        <svg
          className="h-3 w-3"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25"
          />
        </svg>
      </button>
      <button
        type="button"
        title="Maximize"
        onClick={handleMaximize}
        className="rounded p-0.5 text-content-muted transition-colors hover:bg-white/[0.06] hover:text-content-secondary"
      >
        <svg
          className="h-3 w-3"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15"
          />
        </svg>
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Watermark — shown when all panels are closed
// ---------------------------------------------------------------------------

function DissipateWatermark(_props: IWatermarkPanelProps) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-3 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-cyan-500/10 border border-cyan-500/20">
        <svg
          className="h-6 w-6 text-cyan-400"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1.5}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z"
          />
        </svg>
      </div>
      <p className="text-xs font-medium text-content">No panels open</p>
      <p className="max-w-xs text-[10px] text-content-muted">
        Press{' '}
        <kbd className="rounded border border-border bg-gray-800 px-1 py-0.5 font-mono text-content-secondary">
          &#8984;B
        </kbd>{' '}
        to open the panel catalog, or drag panels from the toolbar.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Tab
// ---------------------------------------------------------------------------

let DefaultTabCached: any = null;

function DissipateTab(props: IDockviewPanelHeaderProps) {
  if (!DefaultTabCached) {
    const mod = require('dockview-react'); // eslint-disable-line
    DefaultTabCached = mod.DockviewDefaultTab;
  }
  const Tab = DefaultTabCached!;
  return <Tab {...props} />;
}

// ---------------------------------------------------------------------------
// Inner dockview renderer
// ---------------------------------------------------------------------------

interface InnerProps {
  config: WorkspaceConfig;
  onApiReady: (api: DockviewApi) => void;
  initialLayoutData?: unknown;
  onLayoutChange: (data: unknown) => void;
}

function DockviewInner({ config, onApiReady, initialLayoutData, onLayoutChange }: InnerProps) {
  const changeRef = useRef(onLayoutChange);
  changeRef.current = onLayoutChange;

  const handleReady = useCallback(
    (event: DockviewReadyEvent) => {
      const api = event.api;
      let restored = false;

      // Try initialLayoutData (from layout profiles)
      if (initialLayoutData && typeof initialLayoutData === 'object') {
        const cleaned = validateAndCleanLayout(initialLayoutData, config.components);
        if (cleaned) {
          try {
            api.fromJSON(cleaned as any);
            restored = true;
          } catch {
            /* bad structure */
          }
        }
      }

      // Try localStorage
      if (!restored) {
        const stored = loadFromStorage(config.pageId);
        if (stored) {
          const cleaned = validateAndCleanLayout(stored, config.components);
          if (cleaned) {
            try {
              api.fromJSON(cleaned as any);
              restored = true;
            } catch {
              /* bad structure */
            }
          }
          if (!restored) localStorage.removeItem(storageKey(config.pageId));
        }
      }

      // Fall through to default preset
      if (!restored) config.buildPreset(api, config.defaultPreset);

      onApiReady(api);
      api.onDidLayoutChange(() => {
        saveToStorage(config.pageId, api);
        changeRef.current(api.toJSON());
      });
    },
    [config, onApiReady, initialLayoutData]
  );

  return (
    <DockviewReact
      className="dockview-theme-dissipate"
      onReady={handleReady}
      components={config.components}
      defaultTabComponent={DissipateTab}
      watermarkComponent={DissipateWatermark}
      rightHeaderActionsComponent={GroupActions}
      dndEdges={{ size: { value: 15, type: 'percentage' } }}
      floatingGroupBounds="boundedWithinViewport"
    />
  );
}

// ---------------------------------------------------------------------------
// Public component
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Gated panel wrapper — wraps locked panels in AuthGate for unauthenticated users
// ---------------------------------------------------------------------------

function createGatedComponent(
  OriginalComponent: React.FC<IDockviewPanelProps>,
  panelTitle: string
): React.FC<IDockviewPanelProps> {
  function GatedPanel(props: IDockviewPanelProps) {
    return (
      <AuthGate
        feature={panelTitle}
        preview="Install the extension or connect with X to unlock this panel"
        requires="extension"
      >
        <OriginalComponent {...props} />
      </AuthGate>
    );
  }
  GatedPanel.displayName = `GatedPanel(${panelTitle})`;
  return GatedPanel;
}

function useGatedComponents(
  config: WorkspaceConfig,
  guestPanels?: string[]
): Record<string, React.FC<IDockviewPanelProps>> {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  return useMemo(() => {
    if (!guestPanels?.length || isAuthenticated) return config.components;

    const titleMap = new Map(config.panels.map((p) => [p.id, p.title]));
    const guestSet = new Set(guestPanels);

    const gated: Record<string, React.FC<IDockviewPanelProps>> = {};
    for (const [id, component] of Object.entries(config.components)) {
      if (guestSet.has(id)) {
        gated[id] = component;
      } else {
        gated[id] = createGatedComponent(component, titleMap.get(id) ?? id);
      }
    }
    return gated;
  }, [config.components, config.panels, guestPanels, isAuthenticated]);
}

// ---------------------------------------------------------------------------
// Public component
// ---------------------------------------------------------------------------

export function DockviewWorkspace({
  config,
  stats,
  actions,
  banner,
  guestPanels,
  currentTier,
}: {
  config: WorkspaceConfig;
  /** Stats/badges rendered in center of header (reactive, safe to re-render) */
  stats?: React.ReactNode;
  /** Page-specific action buttons (reactive) */
  actions?: React.ReactNode;
  /** Static content below header, never a panel (reactive) */
  banner?: React.ReactNode;
  /** Panel IDs that guests (unauthenticated users) can see without gating */
  guestPanels?: string[];
  /** Extension tier of the current user — used by the catalog drawer to hide
   *  tier-locked narratives. Defaults to 1 inside the drawer if undefined. */
  currentTier?: number;
}) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const gatedComponents = useGatedComponents(config, guestPanels);
  const gatedConfig = useMemo(
    () => ({ ...config, components: gatedComponents }),
    [config, gatedComponents]
  );

  const apiRef = useRef<DockviewApi | null>(null);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [openPanelIds, setOpenPanelIds] = useState<Set<string>>(new Set());

  const { activeProfile, scheduleAutoSave } = useLayoutProfiles(config.pageId, undefined);

  const syncOpenPanels = useCallback(() => {
    if (!apiRef.current) return;
    const ids = new Set<string>();
    for (const p of apiRef.current.panels) ids.add(p.id);
    setOpenPanelIds(ids);
  }, []);

  const handleApiReady = useCallback(
    (api: DockviewApi) => {
      apiRef.current = api;
      syncOpenPanels();
      api.onDidAddPanel(() => syncOpenPanels());
      api.onDidRemovePanel(() => syncOpenPanels());
    },
    [syncOpenPanels]
  );

  const handleLayoutChange = useCallback(
    (layoutData: unknown) => {
      if (activeProfile) scheduleAutoSave(activeProfile.id, layoutData);
    },
    [activeProfile, scheduleAutoSave]
  );

  const handleTogglePanel = useCallback((panel: PanelDefinition) => {
    if (!apiRef.current) return;
    const existing = apiRef.current.getPanel(panel.id);
    if (existing) {
      existing.api.close();
    } else {
      apiRef.current.addPanel({ id: panel.id, component: panel.id, title: panel.title });
    }
  }, []);

  const handleApplyPreset = useCallback(
    (key: string) => {
      if (!apiRef.current) return;
      apiRef.current.clear();
      config.buildPreset(apiRef.current, key);
      saveToStorage(config.pageId, apiRef.current);
      syncOpenPanels();
    },
    [config, syncOpenPanels]
  );

  const handleResetLayout = useCallback(() => {
    if (!apiRef.current) return;
    localStorage.removeItem(storageKey(config.pageId));
    apiRef.current.clear();
    config.buildPreset(apiRef.current, config.defaultPreset);
    saveToStorage(config.pageId, apiRef.current);
    syncOpenPanels();
  }, [config, syncOpenPanels]);

  // Cmd+B toggles catalog
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === 'b') {
        e.preventDefault();
        setCatalogOpen((v) => !v);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="flex h-full flex-col">
      {/* ── Unified header bar ── */}
      <div className="flex shrink-0 items-center border-b border-border px-3 py-1 gap-3">
        {/* Left zone: back + title */}
        <div className="flex items-center gap-2 min-w-0">
          {config.backHref && (
            <a
              href={config.backHref}
              className="rounded p-0.5 text-content-muted transition-colors hover:bg-surface-card-hover hover:text-content"
            >
              <svg
                className="h-3.5 w-3.5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18"
                />
              </svg>
            </a>
          )}
          <span className="text-xs font-semibold text-content uppercase tracking-wide truncate">
            {config.title}
          </span>
          {config.subtitle && (
            <span className="hidden lg:block text-[10px] text-content-muted font-mono truncate">
              {config.subtitle}
            </span>
          )}
        </div>

        {/* Center zone: stats */}
        {stats && <div className="flex items-center gap-2 mx-auto">{stats}</div>}

        {/* Right zone: actions + workspace + profile */}
        <div className="flex items-center gap-1.5 ml-auto shrink-0">
          {/* Page-specific actions (export, filters, etc.) */}
          {actions}

          {/* Workspace drawer toggle */}
          <button
            type="button"
            onClick={() => setCatalogOpen(true)}
            title="Panels & presets (⌘B)"
            className="rounded p-1 text-content-muted transition-colors hover:bg-surface-card-hover hover:text-accent"
          >
            <svg
              className="h-3.5 w-3.5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.5}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z"
              />
            </svg>
          </button>

          {/* Profile switcher */}
          <LayoutProfileSwitcher
            page={config.pageId}
            currentLayoutData={apiRef.current ? apiRef.current.toJSON() : undefined}
          />
        </div>
      </div>

      {/* ── Static banner (entity identity, page summary — never a panel) ── */}
      {banner && <div className="shrink-0 border-b border-border">{banner}</div>}

      {/* ── Dockview ── */}
      <div className="relative flex-1 min-h-0">
        <DockviewInner
          key={`${activeProfile?.id ?? 'default'}:${isAuthenticated ? 'auth' : 'guest'}`}
          config={gatedConfig}
          onApiReady={handleApiReady}
          initialLayoutData={activeProfile?.layout_data ?? undefined}
          onLayoutChange={handleLayoutChange}
        />
      </div>

      {/* ── Catalog drawer ── */}
      <PanelCatalogDrawer
        open={catalogOpen}
        onClose={() => setCatalogOpen(false)}
        panels={config.panels}
        openPanelIds={openPanelIds}
        onTogglePanel={handleTogglePanel}
        presets={config.presets}
        onApplyPreset={handleApplyPreset}
        onResetLayout={handleResetLayout}
        currentTier={currentTier}
      />
    </div>
  );
}
