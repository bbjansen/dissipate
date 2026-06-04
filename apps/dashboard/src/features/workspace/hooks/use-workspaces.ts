'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/shared/api/api.client';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface WorkspaceProfile {
  id: string;
  user_id: string | null;
  name: string;
  page: string;
  layout_type: string;
  layout_data: {
    description?: string;
    tags?: string[];
    panels?: unknown;
    dockview?: unknown;
    [key: string]: unknown;
  };
  is_default: boolean;
  is_shared: boolean;
  role_default: string | null;
  created_at: string;
  updated_at: string;
}

interface WorkspaceListResponse {
  user: WorkspaceProfile[];
  defaults: WorkspaceProfile[];
  shared: WorkspaceProfile[];
}

interface CreateWorkspacePayload {
  name: string;
  layout_data?: unknown;
  is_shared?: boolean;
}

interface UpdateWorkspacePayload {
  name?: string;
  layout_data?: unknown;
  is_shared?: boolean;
}

const QUERY_KEY = ['workspaces', 'workspace'];

// ---------------------------------------------------------------------------
// List workspaces
// ---------------------------------------------------------------------------

export function useWorkspaceList() {
  const { data, isLoading, error } = useQuery<WorkspaceListResponse>({
    queryKey: QUERY_KEY,
    queryFn: async () => {
      return apiClient<WorkspaceListResponse>('/layout-profiles?page=workspace');
    },
    staleTime: 15_000,
  });

  const workspaces: WorkspaceProfile[] = [
    ...(data?.user ?? []),
    ...(data?.defaults ?? []),
    ...(data?.shared ?? []),
  ];

  // Deduplicate by id
  const seen = new Set<string>();
  const deduped = workspaces.filter((w) => {
    if (seen.has(w.id)) return false;
    seen.add(w.id);
    return true;
  });

  return { workspaces: deduped, isLoading, error };
}

// ---------------------------------------------------------------------------
// Save workspace
// ---------------------------------------------------------------------------

export function useSaveWorkspace() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateWorkspacePayload) =>
      apiClient<WorkspaceProfile>('/layout-profiles', {
        method: 'POST',
        body: {
          name: payload.name,
          page: 'workspace',
          layout_type: 'dockview',
          layout_data: payload.layout_data ?? {},
          is_shared: payload.is_shared ?? false,
        },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    },
  });
}

// ---------------------------------------------------------------------------
// Update workspace
// ---------------------------------------------------------------------------

export function useUpdateWorkspace() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, ...payload }: UpdateWorkspacePayload & { id: string }) =>
      apiClient<WorkspaceProfile>(`/layout-profiles/${id}`, {
        method: 'PUT',
        body: payload,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    },
  });
}

// ---------------------------------------------------------------------------
// Delete workspace
// ---------------------------------------------------------------------------

export function useDeleteWorkspace() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => apiClient<void>(`/layout-profiles/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    },
  });
}
