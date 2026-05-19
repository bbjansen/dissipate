'use client'

import { createContext, useContext, useMemo, type ReactNode } from 'react'
import {
  useEntityDetail as useEntityDetailHook,
  useEntityCoOccurrences,
  useEntityAccounts,
  type EntityDetail,
  type CoOccurrence,
  type EntityAccount,
} from './hooks/useEntities'
import { ENTITY_TYPE_COLORS } from './EntityGraph'

// ---------------------------------------------------------------------------
// Context shape
// ---------------------------------------------------------------------------

export interface EntityDetailContextValue {
  entityId: string
  entity: EntityDetail | undefined
  coOccurrences: CoOccurrence[] | undefined
  accounts: EntityAccount[] | undefined
  typeColor: string
  isLoading: boolean
  isError: boolean
  coocLoading: boolean
  accountsLoading: boolean
  refetch: () => void
}

const EntityDetailContext = createContext<EntityDetailContextValue | null>(null)

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

interface ProviderProps {
  entityId: string
  children: ReactNode
}

export function EntityDetailProvider({ entityId, children }: ProviderProps) {
  const {
    data: entity,
    isLoading,
    isError,
    refetch,
  } = useEntityDetailHook(entityId)
  const { data: coOccurrences, isLoading: coocLoading } =
    useEntityCoOccurrences(entityId)
  const { data: accounts, isLoading: accountsLoading } =
    useEntityAccounts(entityId)

  const typeColor = useMemo(() => {
    const t = entity?.type ?? entity?.entity_type
    return (t ? ENTITY_TYPE_COLORS[t] : undefined) ?? '#6b7280'
  }, [entity])

  const value = useMemo<EntityDetailContextValue>(
    () => ({
      entityId,
      entity,
      coOccurrences,
      accounts,
      typeColor,
      isLoading,
      isError,
      coocLoading,
      accountsLoading,
      refetch,
    }),
    [
      entityId,
      entity,
      coOccurrences,
      accounts,
      typeColor,
      isLoading,
      isError,
      coocLoading,
      accountsLoading,
      refetch,
    ],
  )

  return (
    <EntityDetailContext.Provider value={value}>
      {children}
    </EntityDetailContext.Provider>
  )
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useEntityDetailContext(): EntityDetailContextValue {
  const ctx = useContext(EntityDetailContext)
  if (!ctx)
    throw new Error(
      'useEntityDetailContext must be used inside <EntityDetailProvider>',
    )
  return ctx
}
