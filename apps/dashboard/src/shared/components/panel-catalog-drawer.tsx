/* eslint-disable jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions, max-lines, react-hooks/set-state-in-effect -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useState, useMemo, useEffect } from 'react';
import { LucideIcon } from './lucide-icon';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface PanelDefinition {
  id: string;
  title: string;
  description: string;
  category: string;
  icon: string; // lucide-react icon name (kebab-case)
  size: 'small' | 'medium' | 'large';
}

export interface LayoutPresetDefinition {
  key: string;
  name: string;
  description: string;
  icon: string; // lucide-react icon name (kebab-case)
  group?: 'narrative' | 'advanced';
  requiredTier?: number;
}

interface Props {
  open: boolean;
  onClose: () => void;
  panels: PanelDefinition[];
  openPanelIds: Set<string>;
  onTogglePanel: (panel: PanelDefinition) => void;
  presets: LayoutPresetDefinition[];
  onApplyPreset: (key: string) => void;
  onResetLayout: () => void;
  currentTier?: number;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function PanelCatalogDrawer({
  open,
  onClose,
  panels,
  openPanelIds,
  onTogglePanel,
  presets,
  onApplyPreset,
  onResetLayout,
  currentTier,
}: Props) {
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState<'panels' | 'presets'>('panels');

  useEffect(() => {
    if (open) setSearch('');
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const categories = useMemo(() => {
    const map = new Map<string, PanelDefinition[]>();
    for (const p of panels) {
      const existing = map.get(p.category) ?? [];
      existing.push(p);
      map.set(p.category, existing);
    }
    return map;
  }, [panels]);

  const filteredCategories = useMemo(() => {
    if (!search.trim()) return categories;
    const q = search.toLowerCase();
    const filtered = new Map<string, PanelDefinition[]>();
    for (const [cat, items] of categories) {
      const matched = items.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
      );
      if (matched.length > 0) filtered.set(cat, matched);
    }
    return filtered;
  }, [categories, search]);

  if (!open) return null;

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 z-40 bg-black/30 backdrop-blur-sm" onClick={onClose} />

      {/* Drawer */}
      <div className="fixed right-0 top-0 z-50 flex h-full w-80 flex-col border-l border-border bg-surface shadow-2xl animate-slide-in-right">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 className="text-xs font-semibold text-content">Workspace</h2>
          <button
            onClick={onClose}
            className="rounded-md p-1 text-content-muted transition-colors hover:bg-surface-card-hover hover:text-content"
          >
            <svg
              className="h-4 w-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Tab switcher */}
        <div className="flex border-b border-border">
          <button
            onClick={() => setActiveTab('panels')}
            className={`flex-1 px-4 py-2 text-xs font-medium transition-colors ${
              activeTab === 'panels'
                ? 'border-b-2 border-border-accent text-accent'
                : 'text-content-muted hover:text-content'
            }`}
          >
            Panels
          </button>
          <button
            onClick={() => setActiveTab('presets')}
            className={`flex-1 px-4 py-2 text-xs font-medium transition-colors ${
              activeTab === 'presets'
                ? 'border-b-2 border-border-accent text-accent'
                : 'text-content-muted hover:text-content'
            }`}
          >
            Presets
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto">
          {activeTab === 'panels' && (
            <div>
              {/* Search */}
              <div className="p-3">
                <div className="relative">
                  <svg
                    className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-content-muted"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z"
                    />
                  </svg>
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search panels..."
                    className="w-full rounded-md border border-border bg-surface-secondary py-1.5 pl-8 pr-3 text-xs text-content placeholder-content-muted transition-colors focus:border-border focus:outline-none"
                  />
                </div>
              </div>

              {/* Stats */}
              <div className="flex items-center justify-between px-4 pb-2">
                <span className="text-[10px] text-content-muted">
                  {openPanelIds.size} of {panels.length} active
                </span>
                <button
                  onClick={() => {
                    // Close all panels that are open
                    for (const p of panels) {
                      if (openPanelIds.has(p.id)) {
                        onTogglePanel(p);
                      }
                    }
                  }}
                  className="text-[10px] text-content-muted transition-colors hover:text-red-400"
                >
                  Close all
                </button>
              </div>

              {/* Panel categories */}
              {Array.from(filteredCategories.entries()).map(([category, items]) => (
                <div key={category} className="px-3 pb-3">
                  <div className="mb-1.5 px-1 text-[10px] font-semibold uppercase tracking-widest text-content-muted">
                    {category}
                  </div>
                  <div className="space-y-1">
                    {items.map((panel) => {
                      const isOpen = openPanelIds.has(panel.id);
                      return (
                        <button
                          key={panel.id}
                          onClick={() => onTogglePanel(panel)}
                          className={`group flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-all ${
                            isOpen
                              ? 'bg-cyan-500/8 ring-1 ring-cyan-500/20'
                              : 'hover:bg-white/[0.04]'
                          }`}
                        >
                          <div
                            className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${
                              isOpen ? 'bg-cyan-500/15' : 'bg-surface-card-hover'
                            }`}
                          >
                            <LucideIcon
                              name={panel.icon}
                              className={`h-3.5 w-3.5 ${isOpen ? 'text-cyan-400' : 'text-content-muted'}`}
                            />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`text-xs font-medium ${
                                  isOpen ? 'text-cyan-300' : 'text-content'
                                }`}
                              >
                                {panel.title}
                              </span>
                              {isOpen && <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" />}
                            </div>
                            <span className="text-[10px] text-content-muted leading-tight">
                              {panel.description}
                            </span>
                          </div>
                          <div className="mt-1 shrink-0">
                            {isOpen ? (
                              <svg
                                className="h-3.5 w-3.5 text-cyan-500"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                                strokeWidth={2}
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  d="M4.5 12.75l6 6 9-13.5"
                                />
                              </svg>
                            ) : (
                              <svg
                                className="h-3.5 w-3.5 text-content-muted group-hover:text-content-secondary"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                                strokeWidth={2}
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  d="M12 4.5v15m7.5-7.5h-15"
                                />
                              </svg>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}

              {filteredCategories.size === 0 && (
                <div className="px-4 py-8 text-center text-xs text-content-muted">
                  No panels match &ldquo;{search}&rdquo;
                </div>
              )}
            </div>
          )}

          {activeTab === 'presets' && (
            <div className="p-3 space-y-3">
              <p className="px-1 text-[10px] text-content-muted">
                Apply a preset to rearrange all panels for a specific question. Your current layout
                will be replaced.
              </p>

              {(['narrative', 'advanced'] as const).map((group) => {
                const groupPresets = presets.filter((p) => {
                  const presetGroup = p.group ?? 'narrative';
                  if (presetGroup !== group) return false;
                  if (typeof p.requiredTier === 'number' && (currentTier ?? 1) < p.requiredTier)
                    return false;
                  return true;
                });
                if (groupPresets.length === 0) return null;
                return (
                  <div key={group} className="space-y-1.5">
                    <div className="px-1 text-[10px] font-semibold uppercase tracking-widest text-content-muted">
                      {group === 'narrative' ? 'Narratives' : 'Advanced'}
                    </div>
                    {groupPresets.map((preset) => (
                      <button
                        key={preset.key}
                        onClick={() => {
                          onApplyPreset(preset.key);
                          onClose();
                        }}
                        className="group flex w-full items-start gap-3 rounded-lg px-3 py-3 text-left transition-all hover:bg-white/[0.04]"
                      >
                        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-card-hover group-hover:bg-border">
                          <LucideIcon
                            name={preset.icon}
                            className="h-4 w-4 text-content-secondary group-hover:text-accent"
                          />
                        </div>
                        <div className="flex-1">
                          <span className="text-xs font-semibold text-content group-hover:text-content">
                            {preset.name}
                          </span>
                          <p className="mt-0.5 text-[10px] text-content-muted leading-tight">
                            {preset.description}
                          </p>
                        </div>
                        <LucideIcon
                          name="chevron-right"
                          className="mt-1 h-3.5 w-3.5 shrink-0 text-content-muted group-hover:text-content-secondary"
                        />
                      </button>
                    ))}
                  </div>
                );
              })}

              <div className="mt-4 border-t border-border pt-3">
                <button
                  onClick={() => {
                    onResetLayout();
                    onClose();
                  }}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs text-content-muted transition-colors hover:border-red-500/30 hover:text-red-400"
                >
                  <LucideIcon name="rotate-ccw" className="h-3.5 w-3.5" />
                  Reset to Default
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Keyboard hint */}
        <div className="border-t border-border px-4 py-2">
          <div className="flex items-center gap-2 text-[10px] text-content-muted">
            <kbd className="rounded border border-border bg-surface-card-hover px-1.5 py-0.5 font-mono text-[9px] text-content-secondary">
              Esc
            </kbd>
            <span>close</span>
            <span className="text-border">|</span>
            <kbd className="rounded border border-border bg-surface-card-hover px-1.5 py-0.5 font-mono text-[9px] text-content-secondary">
              /
            </kbd>
            <span>search</span>
          </div>
        </div>
      </div>
    </>
  );
}
