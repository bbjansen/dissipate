'use client';

import { createContext } from 'react';
import type { Entity, EntityGraphResponse } from './hooks/use-entities';

export interface EntityFilterState {
  search: string;
  searchInput: string;
  sort: string;
  order: 'asc' | 'desc';
  entityType: string;
  minMentions: number;
  page: number;
}

export interface EntityFilterActions {
  setSearch: (v: string) => void;
  setSearchInput: (v: string) => void;
  setSort: (v: string) => void;
  setOrder: (v: 'asc' | 'desc') => void;
  setEntityType: (v: string) => void;
  setMinMentions: (v: number) => void;
  setPage: (v: number) => void;
  handleSortChange: (col: string) => void;
  handleSearchSubmit: (e: React.FormEvent) => void;
  resetFilters: () => void;
}

export interface EntityDataState {
  entities: Entity[];
  graphData: EntityGraphResponse | undefined;
  totalPages: number;
  totalEntities: number;
  totalMentions: number;
  topType: string;
  isLoading: boolean;
  isError: boolean;
  graphLoading: boolean;
  refetch: () => void;
}

export type EntityFilterContextValue = EntityFilterState & EntityFilterActions & EntityDataState;

export const EntityFilterContext = createContext<EntityFilterContextValue | null>(null);

export const ENTITY_TYPES = [
  { value: '', label: 'All Types' },
  { value: 'person', label: 'Person' },
  { value: 'organization', label: 'Organization' },
  { value: 'country', label: 'Country' },
  { value: 'region', label: 'Region' },
  { value: 'political_bloc', label: 'Political Bloc' },
  { value: 'narrative', label: 'Narrative' },
  { value: 'event', label: 'Event' },
  { value: 'topic', label: 'Topic' },
  { value: 'technology', label: 'Technology' },
  { value: 'media', label: 'Media' },
];
