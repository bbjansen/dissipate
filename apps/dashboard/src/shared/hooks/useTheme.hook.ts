'use client'

import { useState, useEffect } from 'react'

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

export function useTheme() {
  const [theme, setThemeState] = useState<Theme>(readStoredTheme)

  function setTheme(t: Theme) {
    setThemeState(t)
    localStorage.setItem(STORAGE_KEY, t)
    document.documentElement.setAttribute('data-theme', t)
  }

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return { theme, setTheme, themes: THEMES } as const
}
