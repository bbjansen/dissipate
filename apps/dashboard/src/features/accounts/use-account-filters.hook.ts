'use client';

import { useContext } from 'react';
import { AccountFilterContext, type AccountFilterContextValue } from './account-filter.context';

export function useAccountFilters(): AccountFilterContextValue {
  const ctx = useContext(AccountFilterContext);
  if (!ctx) throw new Error('useAccountFilters must be used inside <AccountFilterProvider>');
  return ctx;
}
