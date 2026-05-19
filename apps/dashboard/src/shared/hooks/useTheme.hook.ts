'use client'

import { useState, useEffect, useCallback, useRef } from 'react'

export const THEMES = ['midnight', 'arctic', 'military', 'corporate'] as const
export type Theme = (typeof THEMES)[number]

const STORAGE_KEY = 'dissipate:theme'
const DEFAULT_THEME: Theme = 'midnight'

function readStoredTheme(): Theme {
  if (typeof window === 'undefined') return DEFAULT_THEME
  const stored = localStorage.getItem(STORAGE_KEY)
  if (stored && (THEMES as readonly string[]).includes(stored)) {
    return stored as Theme
  }
  return DEFAULT_THEME
}

function applyTheme(t: Theme) {
  document.documentElement.setAttribute('data-theme', t)
}

export function useTheme() {
  const [theme, setThemeState] = useState<Theme>(readStoredTheme)
  const committedRef = useRef<Theme>(theme)

  const setTheme = useCallback((t: Theme) => {
    setThemeState(t)
    committedRef.current = t
    localStorage.setItem(STORAGE_KEY, t)
    applyTheme(t)
  }, [])

  const previewTheme = useCallback((t: Theme) => {
    applyTheme(t)
  }, [])

  const clearPreview = useCallback(() => {
    applyTheme(committedRef.current)
  }, [])

  useEffect(() => {
    applyTheme(theme)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return { theme, setTheme, previewTheme, clearPreview, themes: THEMES } as const
}
