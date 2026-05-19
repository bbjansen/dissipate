'use client'

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  type ReactNode,
} from 'react'
import {
  useInvestigation,
  useUpdateInvestigation,
  type InvestigationDetail,
} from '../hooks/useInvestigations'

// ---------------------------------------------------------------------------
// Context value
// ---------------------------------------------------------------------------

export interface InvestigationDetailContextValue {
  investigationId: string
  investigation: InvestigationDetail | undefined
  isLoading: boolean
  isError: boolean
  updateStatus: (status: string) => void
  updateSeverity: (severity: string) => void
  updateName: (name: string) => void
}

const InvestigationDetailContext =
  createContext<InvestigationDetailContextValue | null>(null)

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

interface Props {
  investigationId: string
  children: ReactNode
}

export function InvestigationDetailProvider({ investigationId, children }: Props) {
  const { data: investigation, isLoading, isError } = useInvestigation(investigationId)
  const updateMutation = useUpdateInvestigation()

  const updateStatus = useCallback(
    (status: string) => updateMutation.mutate({ id: investigationId, status }),
    [investigationId, updateMutation],
  )

  const updateSeverity = useCallback(
    (severity: string) => updateMutation.mutate({ id: investigationId, severity }),
    [investigationId, updateMutation],
  )

  const updateName = useCallback(
    (name: string) => updateMutation.mutate({ id: investigationId, name }),
    [investigationId, updateMutation],
  )

  const value = useMemo<InvestigationDetailContextValue>(
    () => ({
      investigationId,
      investigation,
      isLoading,
      isError,
      updateStatus,
      updateSeverity,
      updateName,
    }),
    [investigationId, investigation, isLoading, isError, updateStatus, updateSeverity, updateName],
  )

  return (
    <InvestigationDetailContext.Provider value={value}>
      {children}
    </InvestigationDetailContext.Provider>
  )
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useInvestigationDetailContext(): InvestigationDetailContextValue {
  const ctx = useContext(InvestigationDetailContext)
  if (!ctx) {
    throw new Error(
      'useInvestigationDetailContext must be used inside <InvestigationDetailProvider>',
    )
  }
  return ctx
}
