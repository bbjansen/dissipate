'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type {
  DockviewApi,
  DockviewReadyEvent,
  IDockviewPanelProps,
  IDockviewPanelHeaderProps,
} from 'dockview-react'
import { useLayoutProfiles } from '@/shared/hooks/useLayoutProfiles.hook'
import { LayoutProfileSwitcher } from '@/shared/components/LayoutProfileSwitcher'
import {
  PanelCatalogDrawer,
  type PanelDefinition,
  type LayoutPresetDefinition,
} from '@/shared/components/PanelCatalogDrawer'

// ---------------------------------------------------------------------------
// Types for consumers
// ---------------------------------------------------------------------------

export type { PanelDefinition, LayoutPresetDefinition }

export interface WorkspaceConfig {
  /** Unique page identifier for profile storage */
  pageId: string
  /** Page title shown in the header */
  title: string
  /** Page subtitle */
  subtitle: string
  /** Panel component map — keys match PanelDefinition.id */
  components: Record<string, React.FC<IDockviewPanelProps>>
  /** Available panels with metadata */
  panels: PanelDefinition[]
  /** Layout presets */
  presets: LayoutPresetDefinition[]
  /** Preset layout builders — called with the API to build each preset */
  buildPreset: (api: DockviewApi, presetKey: string) => void
  /** Default preset key to use when no saved layout exists */
  defaultPreset: string
}

// ---------------------------------------------------------------------------
// Storage helpers
// ---------------------------------------------------------------------------

function storageKey(pageId: string): string {
  return `dissipate:dockview_layout:${pageId}`
}

function saveToStorage(pageId: string, api: DockviewApi) {
  try {
    localStorage.setItem(storageKey(pageId), JSON.stringify(api.toJSON()))
  } catch { /* storage full */ }
}

function loadFromStorage(pageId: string): object | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = localStorage.getItem(storageKey(pageId))
    if (raw) return JSON.parse(raw)
  } catch { /* corrupted */ }
  return null
}

// ---------------------------------------------------------------------------
// Tab component
// ---------------------------------------------------------------------------

let DockviewDefaultTabCached: any = null

function DissipateTab(props: IDockviewPanelHeaderProps) {
  if (!DockviewDefaultTabCached) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('dockview-react')
    DockviewDefaultTabCached = mod.DockviewDefaultTab
  }
  const Tab = DockviewDefaultTabCached!
  return <Tab {...props} />
}

// ---------------------------------------------------------------------------
// Main workspace component (lazy-loaded)
// ---------------------------------------------------------------------------

interface InnerProps {
  config: WorkspaceConfig
  DockviewReact: typeof import('dockview-react').DockviewReact
  onApiReady: (api: DockviewApi) => void
  initialLayoutData?: unknown
  onLayoutChange: (data: unknown) => void
}

function DockviewInner({
  config,
  DockviewReact,
  onApiReady,
  initialLayoutData,
  onLayoutChange,
}: InnerProps) {
  const onLayoutChangeRef = useRef(onLayoutChange)
  onLayoutChangeRef.current = onLayoutChange

  const handleReady = useCallback(
    (event: DockviewReadyEvent) => {
      const api = event.api
      let restored = false

      // Try profile data first
      if (initialLayoutData && typeof initialLayoutData === 'object') {
        try {
          api.fromJSON(initialLayoutData as any)
          restored = true
        } catch { /* corrupted profile data */ }
      }

      // Then localStorage
      if (!restored) {
        const stored = loadFromStorage(config.pageId)
        if (stored) {
          try {
            api.fromJSON(stored as any)
            restored = true
          } catch {
            localStorage.removeItem(storageKey(config.pageId))
          }
        }
      }

      // Default preset
      if (!restored) {
        config.buildPreset(api, config.defaultPreset)
      }

      onApiReady(api)

      api.onDidLayoutChange(() => {
        saveToStorage(config.pageId, api)
        onLayoutChangeRef.current(api.toJSON())
      })
    },
    [config, onApiReady, initialLayoutData],
  )

  return (
    <DockviewReact
      className="dockview-theme-dissipate"
      onReady={handleReady}
      components={config.components}
      defaultTabComponent={DissipateTab}
    />
  )
}

// ---------------------------------------------------------------------------
// Public wrapper — handles lazy loading, toolbar, catalog, profiles
// ---------------------------------------------------------------------------

interface Props {
  config: WorkspaceConfig
}

export function DockviewWorkspace({ config }: Props) {
  const apiRef = useRef<DockviewApi | null>(null)
  const [DockviewReactComp, setDockviewReactComp] = useState<typeof import('dockview-react').DockviewReact | null>(null)
  const [catalogOpen, setCatalogOpen] = useState(false)
  const [openPanelIds, setOpenPanelIds] = useState<Set<string>>(new Set())

  const { activeProfile, scheduleAutoSave } = useLayoutProfiles(config.pageId, undefined)

  // Lazy-load dockview (SSR-safe)
  useEffect(() => {
    let cancelled = false
    import('dockview-react').then((mod) => {
      if (!cancelled) setDockviewReactComp(() => mod.DockviewReact)
    })
    return () => { cancelled = true }
  }, [])

  // Track open panels
  const syncOpenPanels = useCallback(() => {
    if (!apiRef.current) return
    const ids = new Set<string>()
    const panels = apiRef.current.panels
    for (const p of panels) {
      ids.add(p.id)
    }
    setOpenPanelIds(ids)
  }, [])

  const handleApiReady = useCallback(
    (api: DockviewApi) => {
      apiRef.current = api
      syncOpenPanels()
      api.onDidAddPanel(() => syncOpenPanels())
      api.onDidRemovePanel(() => syncOpenPanels())
    },
    [syncOpenPanels],
  )

  const handleLayoutChange = useCallback(
    (layoutData: unknown) => {
      if (activeProfile) {
        scheduleAutoSave(activeProfile.id, layoutData)
      }
    },
    [activeProfile, scheduleAutoSave],
  )

  const handleTogglePanel = useCallback(
    (panel: PanelDefinition) => {
      if (!apiRef.current) return
      const existing = apiRef.current.getPanel(panel.id)
      if (existing) {
        existing.api.close()
      } else {
        apiRef.current.addPanel({
          id: panel.id,
          component: panel.id,
          title: panel.title,
        })
      }
    },
    [],
  )

  const handleApplyPreset = useCallback(
    (key: string) => {
      if (!apiRef.current) return
      apiRef.current.clear()
      config.buildPreset(apiRef.current, key)
      saveToStorage(config.pageId, apiRef.current)
      syncOpenPanels()
    },
    [config, syncOpenPanels],
  )

  const handleResetLayout = useCallback(() => {
    if (!apiRef.current) return
    localStorage.removeItem(storageKey(config.pageId))
    apiRef.current.clear()
    config.buildPreset(apiRef.current, config.defaultPreset)
    saveToStorage(config.pageId, apiRef.current)
    syncOpenPanels()
  }, [config, syncOpenPanels])

  // Keyboard shortcut: Cmd+B toggles catalog
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === 'b') {
        e.preventDefault()
        setCatalogOpen((v) => !v)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const initialLayoutData = activeProfile?.layout_data ?? undefined

  return (
    <div className="flex h-screen flex-col bg-gray-950">
      {/* Toolbar */}
      <div className="flex shrink-0 items-center justify-between border-b border-gray-800/50 px-4 py-2 lg:px-6">
        <div>
          <h1 className="text-base font-semibold tracking-wide text-gray-100 uppercase">
            {config.title}
          </h1>
          <p className="mt-0.5 text-[10px] text-gray-500 font-mono">
            {config.subtitle}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Workspace catalog */}
          <button
            type="button"
            onClick={() => setCatalogOpen(true)}
            className="flex items-center gap-1.5 rounded-lg border border-gray-700 bg-gray-800/60 px-3 py-1.5 text-xs font-medium text-gray-400 transition-colors hover:border-cyan-500/40 hover:text-cyan-400"
          >
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z" />
            </svg>
            Workspace
            <kbd className="hidden sm:inline-flex rounded border border-gray-700 bg-gray-800 px-1 py-0.5 text-[9px] font-mono text-gray-500">
              {typeof navigator !== 'undefined' && /Mac/.test(navigator.userAgent) ? '\u2318' : 'Ctrl'}B
            </kbd>
          </button>

          {/* Profile switcher */}
          <LayoutProfileSwitcher
            page={config.pageId}
            currentLayoutData={apiRef.current ? apiRef.current.toJSON() : undefined}
          />

          {/* Live indicator */}
          <div className="flex items-center gap-2 border-l border-gray-800 pl-3">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
            </span>
            <span className="text-[10px] text-emerald-400 font-mono">LIVE</span>
          </div>
        </div>
      </div>

      {/* Dockview */}
      <div className="relative flex-1">
        {DockviewReactComp ? (
          <DockviewInner
            config={config}
            DockviewReact={DockviewReactComp}
            onApiReady={handleApiReady}
            initialLayoutData={initialLayoutData}
            onLayoutChange={handleLayoutChange}
          />
        ) : (
          <div className="flex h-full items-center justify-center">
            <div className="flex items-center gap-3 text-sm text-gray-500">
              <svg className="h-5 w-5 animate-spin text-cyan-500" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              Loading workspace...
            </div>
          </div>
        )}
      </div>

      {/* Panel catalog drawer */}
      <PanelCatalogDrawer
        open={catalogOpen}
        onClose={() => setCatalogOpen(false)}
        panels={config.panels}
        openPanelIds={openPanelIds}
        onTogglePanel={handleTogglePanel}
        presets={config.presets}
        onApplyPreset={handleApplyPreset}
        onResetLayout={handleResetLayout}
      />
    </div>
  )
}
