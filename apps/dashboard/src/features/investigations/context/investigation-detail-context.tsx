'use client';

import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';
import {
  useInvestigation,
  useUpdateInvestigation,
  type InvestigationDetail,
} from '../hooks/use-investigations';

// ---------------------------------------------------------------------------
// Context value
// ---------------------------------------------------------------------------

export interface InvestigationDetailContextValue {
  investigationId: string;
  investigation: InvestigationDetail | undefined;
  isLoading: boolean;
  isError: boolean;
  updateError: boolean;
  updateStatus: (status: string) => void;
  updateSeverity: (severity: string) => void;
  updateName: (name: string) => void;
}

const InvestigationDetailContext = createContext<InvestigationDetailContextValue | null>(null);

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

interface Props {
  investigationId: string;
  children: ReactNode;
}

export function InvestigationDetailProvider({ investigationId, children }: Props) {
  const { data: investigation, isLoading, isError } = useInvestigation(investigationId);
  const updateMutation = useUpdateInvestigation();
  const mutate = updateMutation.mutate;
  const updateError = updateMutation.isError;

  const updateStatus = useCallback(
    (status: string) => mutate({ id: investigationId, status }),
    [investigationId, mutate]
  );

  const updateSeverity = useCallback(
    (severity: string) => mutate({ id: investigationId, severity }),
    [investigationId, mutate]
  );

  const updateName = useCallback(
    (name: string) => mutate({ id: investigationId, name }),
    [investigationId, mutate]
  );

  const value = useMemo<InvestigationDetailContextValue>(
    () => ({
      investigationId,
      investigation,
      isLoading,
      isError,
      updateError,
      updateStatus,
      updateSeverity,
      updateName,
    }),
    [
      investigationId,
      investigation,
      isLoading,
      isError,
      updateError,
      updateStatus,
      updateSeverity,
      updateName,
    ]
  );

  return (
    <InvestigationDetailContext.Provider value={value}>
      {children}
    </InvestigationDetailContext.Provider>
  );
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useInvestigationDetailContext(): InvestigationDetailContextValue {
  const ctx = useContext(InvestigationDetailContext);
  if (!ctx) {
    throw new Error(
      'useInvestigationDetailContext must be used inside <InvestigationDetailProvider>'
    );
  }
  return ctx;
}
