'use client';

// Barrel for the entity-filter triple. The original 250-LOC file split into:
//   - entity-filter.context.ts   (context, types, ENTITY_TYPES constant)
//   - entity-filter.provider.tsx (provider component)
//   - use-entity-filters.hook.ts (useContext hook)

export { EntityFilterContext, ENTITY_TYPES } from './entity-filter.context';
export type {
  EntityFilterState,
  EntityFilterActions,
  EntityDataState,
  EntityFilterContextValue,
} from './entity-filter.context';
export { EntityFilterProvider } from './entity-filter.provider';
export { useEntityFilters } from './use-entity-filters.hook';
