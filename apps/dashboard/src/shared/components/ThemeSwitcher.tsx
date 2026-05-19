'use client'

import { useState, useRef, useEffect } from 'react'
import { useTheme, THEMES, type Theme } from '@/shared/hooks/useTheme.hook'

const THEME_META: Record<Theme, { label: string; colors: [string, string, string, string] }> = {
  midnight: {
    label: 'Midnight',
    colors: ['#030712', '#06b6d4', '#ef4444', '#22c55e'],
  },
  arctic: {
    label: 'Arctic Light',
    colors: ['#f8fafc', '#0891b2', '#dc2626', '#16a34a'],
  },
  military: {
    label: 'Military Green',
    colors: ['#0a0f0a', '#22c55e', '#f87171', '#4ade80'],
  },
  corporate: {
    label: 'Corporate Blue',
    colors: ['#0c1220', '#3b82f6', '#ef4444', '#22c55e'],
  },
}

export function ThemeSwitcher() {
  const { theme, setTheme } = useTheme()
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    if (open) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [open])

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen(prev => !prev)}
        className="flex items-center justify-center rounded-md p-1.5 text-gray-500 transition-colors hover:bg-[var(--bg-card-hover)] hover:text-[var(--text-secondary)]"
        aria-label="Switch theme"
        title="Switch theme"
      >
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M4.098 19.902a3.75 3.75 0 005.304 0l6.401-6.402M6.75 21A3.75 3.75 0 013 17.25V4.125C3 3.504 3.504 3 4.125 3h5.25c.621 0 1.125.504 1.125 1.125v4.072M6.75 21a3.75 3.75 0 003.75-3.75V8.197M6.75 21h13.125c.621 0 1.125-.504 1.125-1.125v-5.25c0-.621-.504-1.125-1.125-1.125h-4.072M10.5 8.197l2.88-2.88c.438-.439 1.15-.439 1.59 0l3.712 3.713c.44.44.44 1.152 0 1.59l-2.879 2.88M6.75 17.25h.008v.008H6.75v-.008z"
          />
        </svg>
      </button>

      {open && (
        <div className="absolute bottom-full left-0 mb-2 w-52 rounded-lg border border-[var(--border-primary)] bg-[var(--bg-secondary)] p-1.5 shadow-xl z-[60]">
          <div className="px-2 py-1.5 mb-1">
            <span className="text-[10px] font-semibold tracking-widest text-[var(--text-muted)] uppercase">Theme</span>
          </div>
          {THEMES.map(t => {
            const meta = THEME_META[t]
            const isActive = t === theme
            return (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setTheme(t)
                  setOpen(false)
                }}
                className={`flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-sm transition-colors ${
                  isActive
                    ? 'bg-[var(--bg-card)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-card-hover)] hover:text-[var(--text-primary)]'
                }`}
              >
                {/* Color preview dots */}
                <div className="flex items-center gap-1">
                  {meta.colors.map((color, i) => (
                    <span
                      key={i}
                      className="h-2.5 w-2.5 rounded-full border border-[var(--border-primary)]"
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </div>

                <span className="flex-1 text-left text-xs font-medium">{meta.label}</span>

                {/* Active checkmark */}
                {isActive && (
                  <svg className="h-3.5 w-3.5 text-[var(--accent-primary)]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                  </svg>
                )}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
