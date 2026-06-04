'use client';

import { createContext } from 'react';
import type { AuditEntry, AuditLogResponse } from './hooks/use-audit-log';

export interface AuditFilterState {
  action: string;
  resource_type: string;
  dateRange: string;
  actorSearch: string;
  page: number;
}

export interface AuditFilterActions {
  setAction: (v: string) => void;
  setResourceType: (v: string) => void;
  setDateRange: (v: string) => void;
  setActorSearch: (v: string) => void;
  setPage: (v: number) => void;
}

export interface AuditDataState {
  data: AuditLogResponse | undefined;
  entries: AuditEntry[];
  todayTotal: number | undefined;
  totalPages: number;
  isLoading: boolean;
  mostCommonAction: string | null;
}

export type AuditFilterContextValue = AuditFilterState & AuditFilterActions & AuditDataState;

export const AuditFilterContext = createContext<AuditFilterContextValue | null>(null);
