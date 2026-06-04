'use client';

import { useContext } from 'react';
import { EntityFilterContext, type EntityFilterContextValue } from './entity-filter.context';

export function useEntityFilters(): EntityFilterContextValue {
  const ctx = useContext(EntityFilterContext);
  if (!ctx) throw new Error('useEntityFilters must be used inside <EntityFilterProvider>');
  return ctx;
}
