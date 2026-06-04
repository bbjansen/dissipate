/* eslint-disable max-lines, react-hooks/set-state-in-effect -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useTheme, THEMES, type Theme } from '@/shared/hooks/use-theme.hook';

const THEME_META: Record<
  Theme,
  {
    label: string;
    description: string;
    bg: string;
    cardBg: string;
    accent: string;
    text: string;
    textMuted: string;
    danger: string;
    success: string;
  }
> = {
  midnight: {
    label: 'Midnight',
    description: 'Dark with cyan accents',
    bg: '#030712',
    cardBg: '#111827',
    accent: '#06b6d4',
    text: '#f9fafb',
    textMuted: '#6b7280',
    danger: '#ef4444',
    success: '#22c55e',
  },
  arctic: {
    label: 'Arctic Light',
    description: 'Clean light interface',
    bg: '#f8fafc',
    cardBg: '#ffffff',
    accent: '#0891b2',
    text: '#0f172a',
    textMuted: '#94a3b8',
    danger: '#dc2626',
    success: '#16a34a',
  },
  military: {
    label: 'Military',
    description: 'Tactical green tones',
    bg: '#0a0f0a',
    cardBg: '#142814',
    accent: '#22c55e',
    text: '#d4edda',
    textMuted: '#5a8a5e',
    danger: '#f87171',
    success: '#4ade80',
  },
  corporate: {
    label: 'Corporate',
    description: 'Professional blue palette',
    bg: '#0c1220',
    cardBg: '#1e293b',
    accent: '#3b82f6',
    text: '#e2e8f0',
    textMuted: '#64748b',
    danger: '#ef4444',
    success: '#22c55e',
  },
};

function MiniPreview({ meta }: { meta: (typeof THEME_META)[Theme] }) {
  return (
    <div
      className="w-full h-[42px] rounded overflow-hidden border border-black/10 flex flex-col"
      style={{ backgroundColor: meta.bg }}
    >
      {/* Fake top bar */}
      <div
        className="flex items-center gap-1 px-1.5 py-[3px]"
        style={{ backgroundColor: meta.cardBg }}
      >
        <span
          className="h-[3px] rounded-full"
          style={{ width: 12, backgroundColor: meta.accent }}
        />
        <span
          className="h-[3px] rounded-full"
          style={{ width: 8, backgroundColor: meta.textMuted }}
        />
        <span className="flex-1" />
        <span className="h-[4px] w-[4px] rounded-full" style={{ backgroundColor: meta.danger }} />
        <span className="h-[4px] w-[4px] rounded-full" style={{ backgroundColor: meta.success }} />
      </div>
      {/* Fake content area */}
      <div className="flex-1 flex gap-1 px-1.5 py-1">
        {/* Sidebar */}
        <div className="flex flex-col gap-[2px] w-3" style={{ opacity: 0.6 }}>
          <span
            className="h-[2px] rounded-full"
            style={{ backgroundColor: meta.textMuted, width: '100%' }}
          />
          <span
            className="h-[2px] rounded-full"
            style={{ backgroundColor: meta.accent, width: '100%' }}
          />
          <span
            className="h-[2px] rounded-full"
            style={{ backgroundColor: meta.textMuted, width: '80%' }}
          />
        </div>
        {/* Main content */}
        <div className="flex-1 flex flex-col gap-[2px] pl-1">
          <span
            className="h-[2px] rounded-full"
            style={{ backgroundColor: meta.text, width: '60%', opacity: 0.5 }}
          />
          <div className="flex gap-[3px]">
            <span className="h-[6px] flex-1 rounded-sm" style={{ backgroundColor: meta.cardBg }} />
            <span className="h-[6px] flex-1 rounded-sm" style={{ backgroundColor: meta.cardBg }} />
          </div>
          <span
            className="h-[2px] rounded-full"
            style={{ backgroundColor: meta.textMuted, width: '40%', opacity: 0.4 }}
          />
        </div>
      </div>
    </div>
  );
}

export function ThemeSwitcher() {
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [pos, setPos] = useState({ left: 0, bottom: 0 });
  const containerRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        panelRef.current &&
        !panelRef.current.contains(target)
      ) {
        setOpen(false);
      }
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === 'Escape' && open) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleEscape);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  const handleSelect = useCallback(
    (t: Theme) => {
      setTheme(t);
      setOpen(false);
    },
    [setTheme]
  );

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        ref={buttonRef}
        onClick={() => {
          if (!open && buttonRef.current) {
            const rect = buttonRef.current.getBoundingClientRect();
            setPos({ left: rect.left, bottom: window.innerHeight - rect.top + 8 });
          }
          setOpen((prev) => !prev);
        }}
        className="flex items-center gap-2 rounded-md px-2 py-1.5 text-[var(--text-muted)] transition-all duration-200 hover:bg-[var(--bg-card-hover)] hover:text-[var(--text-secondary)]"
        aria-label="Switch theme"
        aria-expanded={open}
        aria-haspopup="listbox"
      >
        {/* Active theme swatch */}
        <span
          className="h-3.5 w-3.5 rounded-full ring-1 ring-[var(--border-primary)] ring-offset-1 ring-offset-[var(--bg-secondary)]"
          style={{ backgroundColor: THEME_META[theme].accent }}
        />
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
            d="M4.098 19.902a3.75 3.75 0 005.304 0l6.401-6.402M6.75 21A3.75 3.75 0 013 17.25V4.125C3 3.504 3.504 3 4.125 3h5.25c.621 0 1.125.504 1.125 1.125v4.072M6.75 21a3.75 3.75 0 003.75-3.75V8.197M6.75 21h13.125c.621 0 1.125-.504 1.125-1.125v-5.25c0-.621-.504-1.125-1.125-1.125h-4.072M10.5 8.197l2.88-2.88c.438-.439 1.15-.439 1.59 0l3.712 3.713c.44.44.44 1.152 0 1.59l-2.879 2.88M6.75 17.25h.008v.008H6.75v-.008z"
          />
        </svg>
      </button>

      {/* Dropdown panel — portaled to body to escape sidebar overflow */}
      {mounted &&
        createPortal(
          <div
            ref={panelRef}
            role="listbox"
            aria-label="Select theme"
            className={`fixed w-56 rounded-xl border border-[var(--border-primary)] bg-[var(--bg-secondary)] shadow-2xl z-[60] transition-all duration-200 origin-bottom-left ${
              open
                ? 'opacity-100 scale-100 pointer-events-auto'
                : 'opacity-0 scale-95 pointer-events-none'
            }`}
            style={{ left: pos.left, bottom: pos.bottom }}
          >
            <div className="p-2">
              <div className="px-2 pt-1 pb-2">
                <span className="text-[10px] font-semibold tracking-widest text-[var(--text-muted)] uppercase">
                  Theme
                </span>
              </div>

              <div className="space-y-1">
                {THEMES.map((t) => {
                  const meta = THEME_META[t];
                  const isActive = t === theme;
                  return (
                    <button
                      key={t}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      onClick={() => handleSelect(t)}
                      onMouseEnter={() => {}}
                      onMouseLeave={() => {}}
                      className={`group flex w-full items-center gap-3 rounded-lg p-2 text-left transition-all duration-150 ${
                        isActive
                          ? 'bg-[var(--bg-card)] ring-1 ring-[var(--border-accent)]'
                          : 'hover:bg-[var(--bg-card-hover)]'
                      }`}
                    >
                      {/* Mini UI preview */}
                      <div className="w-16 shrink-0">
                        <MiniPreview meta={meta} />
                      </div>

                      {/* Label + description */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`text-xs font-semibold truncate ${
                              isActive
                                ? 'text-[var(--text-primary)]'
                                : 'text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]'
                            }`}
                          >
                            {meta.label}
                          </span>
                          {isActive && (
                            <svg
                              className="h-3 w-3 shrink-0 text-[var(--accent-primary)]"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                              strokeWidth={3}
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M4.5 12.75l6 6 9-13.5"
                              />
                            </svg>
                          )}
                        </div>
                        <span
                          className={`text-[10px] leading-tight ${
                            isActive
                              ? 'text-[var(--text-muted)]'
                              : 'text-[var(--text-muted)] group-hover:text-[var(--text-secondary)]'
                          }`}
                        >
                          {meta.description}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
