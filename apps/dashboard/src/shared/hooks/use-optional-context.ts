'use client';

import { useContext, type Context } from 'react';

/**
 * Like useContext but returns null instead of throwing when no provider exists.
 * Enables the context-aware fallback pattern in smart panel hooks.
 * The context must use null as its default value: createContext(null)
 */
export function useOptionalContext<T>(context: Context<T | null>): T | null {
  return useContext(context);
}
