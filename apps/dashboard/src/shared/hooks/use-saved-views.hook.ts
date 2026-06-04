/* eslint-disable max-params, react-hooks/set-state-in-effect -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useState, useCallback, useEffect } from 'react';
import { useRouter } from 'next/navigation';

const STORAGE_KEY = 'dissipate:saved_views';

export interface SavedView {
  id: string;
  name: string;
  page: string; // '/campaigns', '/accounts', '/network', '/alerts', '/entities'
  filters: Record<string, string>; // URL-safe key-value pairs
  description?: string;
  createdAt: string;
}

function generateId(): string {
  return crypto.randomUUID();
}

function loadViews(): SavedView[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistViews(views: SavedView[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(views));
  } catch {
    // localStorage may be full or disabled
  }
}

export function useSavedViews() {
  const router = useRouter();
  // Initialize empty so SSR and first CSR render agree; hydrate from storage after mount.
  const [views, setViews] = useState<SavedView[]>([]);

  useEffect(() => {
    setViews(loadViews());
  }, []);

  useEffect(() => {
    persistViews(views);
  }, [views]);

  const saveView = useCallback(
    (name: string, page: string, filters: Record<string, string>, description?: string) => {
      const view: SavedView = {
        id: generateId(),
        name,
        page,
        filters,
        description,
        createdAt: new Date().toISOString(),
      };
      setViews((prev) => [view, ...prev]);
    },
    []
  );

  const deleteView = useCallback((id: string) => {
    setViews((prev) => prev.filter((v) => v.id !== id));
  }, []);

  const loadView = useCallback(
    (id: string) => {
      const view = views.find((v) => v.id === id);
      if (!view) return;

      const params = new URLSearchParams(view.filters);
      const query = params.toString();
      const url = query ? `${view.page}?${query}` : view.page;
      router.push(url);
    },
    [views, router]
  );

  const clearAll = useCallback(() => {
    setViews([]);
  }, []);

  return { views, saveView, deleteView, loadView, clearAll };
}
