'use client';

import { useContext } from 'react';
import {
  InvestigationListFilterContext,
  type InvestigationListFilterContextValue,
} from './investigation-list-filter.context';

export function useInvestigationListFilters(): InvestigationListFilterContextValue {
  const ctx = useContext(InvestigationListFilterContext);
  if (!ctx) {
    throw new Error(
      'useInvestigationListFilters must be used inside <InvestigationListFilterProvider>'
    );
  }
  return ctx;
}
