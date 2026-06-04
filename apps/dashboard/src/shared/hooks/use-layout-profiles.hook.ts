/* eslint-disable max-lines, react-hooks/set-state-in-effect -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient, ApiError } from '@/shared/api/api.client';

export const STORAGE_KEY = 'dissipate:layout_profiles';
const AUTO_SAVE_DEBOUNCE_MS = 2000;
// localStorage caps total origin storage at ~5MB; cap our share to keep
// headroom for other features. JS object key insertion order (ES2015+) is
// preserved for string non-integer keys, which gives us a free LRU ordering.
export const MAX_PROFILE_CACHE_BYTES = 1_000_000;

export interface LayoutProfile {
  id: string;
  user_id: string | null;
  name: string;
  page: string;
  layout_type: string;
  layout_data: unknown;
  is_default: boolean;
  is_shared: boolean;
  role_default: string | null;
  created_at: string;
  updated_at: string;
}

interface LayoutProfilesResponse {
  user: LayoutProfile[];
  defaults: LayoutProfile[];
  shared: LayoutProfile[];
}

interface CreateProfilePayload {
  user_id?: string;
  name: string;
  page: string;
  layout_type?: string;
  layout_data?: unknown;
  is_default?: boolean;
  is_shared?: boolean;
  role_default?: string;
}

interface UpdateProfilePayload {
  name?: string;
  layout_data?: unknown;
  is_default?: boolean;
  is_shared?: boolean;
}

// localStorage fallback for offline mode
function loadFromStorage(page: string): LayoutProfilesResponse {
  if (typeof window === 'undefined') return { user: [], defaults: [], shared: [] };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { user: [], defaults: [], shared: [] };
    const all: Record<string, LayoutProfilesResponse> = JSON.parse(raw);
    return all[page] ?? { user: [], defaults: [], shared: [] };
  } catch {
    return { user: [], defaults: [], shared: [] };
  }
}

function evictOldest(
  all: Record<string, LayoutProfilesResponse>
): Record<string, LayoutProfilesResponse> {
  const keys = Object.keys(all);
  if (keys.length === 0) return all;
  const oldest = keys[0];
  // Rebuild the record without the oldest key while preserving insertion
  // order of the remaining entries.
  const next: Record<string, LayoutProfilesResponse> = {};
  for (const key of keys) {
    if (key === oldest) continue;
    next[key] = all[key];
  }
  return next;
}

export function persistToStorage(page: string, data: LayoutProfilesResponse): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const existing: Record<string, LayoutProfilesResponse> = raw ? JSON.parse(raw) : {};
    // LRU touch: drop any prior entry for this page so the rewrite places it
    // at the end of the insertion order. After this, `page` is the
    // most-recently-used key.
    let all: Record<string, LayoutProfilesResponse> = {};
    for (const key of Object.keys(existing)) {
      if (key === page) continue;
      all[key] = existing[key];
    }
    all[page] = data;

    // Evict oldest entries until serialized size is under the cap. Keep at
    // least the just-written `page` entry — never evict it on this pass.
    let serialized = JSON.stringify(all);
    while (serialized.length > MAX_PROFILE_CACHE_BYTES && Object.keys(all).length > 1) {
      all = evictOldest(all);
      serialized = JSON.stringify(all);
    }

    try {
      localStorage.setItem(STORAGE_KEY, serialized);
    } catch {
      // Quota error or similar: evict more aggressively and retry once.
      while (Object.keys(all).length > 1) {
        all = evictOldest(all);
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
          return;
        } catch {
          // keep evicting
        }
      }
      // Give up silently — matches prior behaviour when storage is unavailable.
    }
  } catch {
    // localStorage may be full or disabled
  }
}

const EMPTY_PROFILES: LayoutProfilesResponse = { user: [], defaults: [], shared: [] };

export function useLayoutProfiles(page: string, userId?: string) {
  const queryClient = useQueryClient();
  const [isOffline, setIsOffline] = useState(false);
  // Gate localStorage reads behind a mounted flag so SSR and the first CSR
  // render produce identical markup (both see an empty profile list). Without
  // this, components like LayoutProfileSwitcher render a conditional `<span>`
  // counter on the client (when storage has cached profiles) that the server
  // omits, causing a hydration mismatch.
  const [mounted, setMounted] = useState(false);
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingAutoSaveRef = useRef<{ id: string; layoutData: unknown } | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const queryKey = ['layout-profiles', page, userId ?? 'anonymous'];

  const { data, isLoading, error } = useQuery<LayoutProfilesResponse>({
    queryKey,
    retry: false,
    queryFn: async () => {
      try {
        const params = new URLSearchParams({ page });
        if (userId) params.set('user_id', userId);
        const result = await apiClient<LayoutProfilesResponse>(
          `/layout-profiles?${params.toString()}`
        );
        setIsOffline(false);
        persistToStorage(page, result);
        return result;
      } catch (err) {
        if (err instanceof ApiError) throw err;
        // Network error, fall back to localStorage
        setIsOffline(true);
        return loadFromStorage(page);
      }
    },
    staleTime: 30_000,
  });

  const profiles = data ?? (mounted ? loadFromStorage(page) : EMPTY_PROFILES);

  // Active profile: first is_default among user profiles, or first user profile, or null
  const activeProfile = profiles.user.find((p) => p.is_default) ?? profiles.user[0] ?? null;

  const createMutation = useMutation({
    mutationFn: (payload: CreateProfilePayload) =>
      apiClient<LayoutProfile>('/layout-profiles', { method: 'POST', body: payload }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, ...payload }: UpdateProfilePayload & { id: string }) =>
      apiClient<LayoutProfile>(`/layout-profiles/${id}`, { method: 'PUT', body: payload }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiClient<void>(`/layout-profiles/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey });
    },
  });

  const setDefaultMutation = useMutation({
    mutationFn: (id: string) =>
      apiClient<{ status: string }>(`/layout-profiles/${id}/set-default`, { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey });
    },
  });

  const saveProfile = useCallback(
    async (name: string, layoutData: unknown) => {
      return createMutation.mutateAsync({
        user_id: userId,
        name,
        page,
        layout_type: 'grid',
        layout_data: layoutData,
      });
    },
    [createMutation, userId, page]
  );

  const updateProfile = useCallback(
    async (id: string, payload: UpdateProfilePayload) => {
      return updateMutation.mutateAsync({ id, ...payload });
    },
    [updateMutation]
  );

  const deleteProfile = useCallback(
    async (id: string) => {
      return deleteMutation.mutateAsync(id);
    },
    [deleteMutation]
  );

  const setDefault = useCallback(
    async (id: string) => {
      return setDefaultMutation.mutateAsync(id);
    },
    [setDefaultMutation]
  );

  const duplicateProfile = useCallback(
    async (sourceId: string, newName: string) => {
      const source = [...profiles.user, ...profiles.defaults, ...profiles.shared].find(
        (p) => p.id === sourceId
      );
      if (!source) return;
      return createMutation.mutateAsync({
        user_id: userId,
        name: newName,
        page,
        layout_type: source.layout_type,
        layout_data: source.layout_data,
      });
    },
    [profiles, createMutation, userId, page]
  );

  const toggleShare = useCallback(
    async (id: string) => {
      const profile = profiles.user.find((p) => p.id === id);
      if (!profile) return;
      return updateMutation.mutateAsync({ id, is_shared: !profile.is_shared });
    },
    [profiles.user, updateMutation]
  );

  // Auto-save: debounced update of layout_data for a profile
  const scheduleAutoSave = useCallback(
    (id: string, layoutData: unknown) => {
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
      }
      pendingAutoSaveRef.current = { id, layoutData };
      autoSaveTimerRef.current = setTimeout(() => {
        const pending = pendingAutoSaveRef.current;
        if (pending) {
          updateMutation.mutate({ id: pending.id, layout_data: pending.layoutData });
          pendingAutoSaveRef.current = null;
        }
      }, AUTO_SAVE_DEBOUNCE_MS);
    },
    [updateMutation]
  );

  // Flush pending auto-save on unmount
  useEffect(() => {
    return () => {
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
        const pending = pendingAutoSaveRef.current;
        if (pending) {
          // Fire-and-forget save
          apiClient(`/layout-profiles/${pending.id}`, {
            method: 'PUT',
            body: { layout_data: pending.layoutData },
          }).catch(() => {});
        }
      }
    };
  }, []);

  return {
    profiles,
    activeProfile,
    isLoading,
    isOffline,
    error,
    saveProfile,
    updateProfile,
    deleteProfile,
    setDefault,
    duplicateProfile,
    toggleShare,
    scheduleAutoSave,
    isSaving: createMutation.isPending || updateMutation.isPending,
  };
}
