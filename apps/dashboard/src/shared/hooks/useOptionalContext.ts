'use client'

import { useContext, type Context } from 'react'

/**
 * Like useContext but returns null instead of throwing when no provider exists.
 * Enables the context-aware fallback pattern in smart panel hooks.
 *
 * Usage:
 *   const ctx = useOptionalContext(MyContext)
 *   if (ctx) { /* use coordinated state */ }
 *   else { /* fallback to direct API */ }
 *
 * IMPORTANT: The context must use `null` as its default value for this to work.
 * e.g., createContext<MyContextValue | null>(null)
 */
export function useOptionalContext<T>(context: Context<T | null>): T | null {
  return useContext(context)
}
