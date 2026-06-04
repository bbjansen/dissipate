import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/shared/api/api.client';

export interface Investigation {
  investigation_id: string;
  name: string;
  description: string | null;
  status: 'open' | 'in_progress' | 'closed' | 'archived';
  severity: 'low' | 'medium' | 'high' | 'critical';
  lead_analyst: string;
  tags: string[];
  created_at: string;
  updated_at: string;
  item_count: number;
  note_count: number;
}

export interface InvestigationItem {
  id: string;
  investigation_id: string;
  item_type: string;
  item_id: string;
  label: string | null;
  notes: string | null;
  pinned: boolean;
  added_at: string;
}

export interface InvestigationNote {
  id: string;
  investigation_id: string;
  author: string;
  content: string;
  created_at: string;
}

export interface InvestigationDetail extends Investigation {
  items: InvestigationItem[];
  notes: InvestigationNote[];
}

export interface TimelineEntry {
  id: string;
  entry_type: 'item' | 'note';
  item_type: string | null;
  item_id: string | null;
  label: string | null;
  notes: string | null;
  pinned: boolean;
  timestamp: string;
}

export function useInvestigationList() {
  return useQuery<Investigation[]>({
    queryKey: ['investigations'],
    queryFn: () => apiClient<Investigation[]>('/investigations'),
    staleTime: 10_000,
  });
}

export function useInvestigation(id: string | undefined) {
  return useQuery<InvestigationDetail>({
    queryKey: ['investigations', id],
    queryFn: () => apiClient<InvestigationDetail>(`/investigations/${id}`),
    enabled: !!id,
    staleTime: 5_000,
  });
}

export function useInvestigationTimeline(id: string | undefined) {
  return useQuery<TimelineEntry[]>({
    queryKey: ['investigations', id, 'timeline'],
    queryFn: () => apiClient<TimelineEntry[]>(`/investigations/${id}/timeline`),
    enabled: !!id,
    staleTime: 5_000,
  });
}

export function useCreateInvestigation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: {
      name: string;
      description?: string;
      severity?: string;
      tags?: string[];
    }) => apiClient<Investigation>('/investigations', { method: 'POST', body: data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['investigations'] });
    },
  });
}

export function useUpdateInvestigation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      ...data
    }: {
      id: string;
      name?: string;
      description?: string;
      status?: string;
      severity?: string;
    }) => apiClient<Investigation>(`/investigations/${id}`, { method: 'PUT', body: data }),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['investigations'] });
      queryClient.invalidateQueries({ queryKey: ['investigations', variables.id] });
    },
  });
}

export function useDeleteInvestigation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) =>
      apiClient<{ deleted: boolean }>(`/investigations/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['investigations'] });
    },
  });
}

export function useAddItem() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      investigationId,
      ...data
    }: {
      investigationId: string;
      item_type: string;
      item_id: string;
      label?: string;
      notes?: string;
    }) =>
      apiClient<InvestigationItem>(`/investigations/${investigationId}/items`, {
        method: 'POST',
        body: data,
      }),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['investigations', variables.investigationId] });
      queryClient.invalidateQueries({
        queryKey: ['investigations', variables.investigationId, 'timeline'],
      });
      queryClient.invalidateQueries({ queryKey: ['investigations'] });
    },
  });
}

export function useRemoveItem() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ investigationId, itemId }: { investigationId: string; itemId: string }) =>
      apiClient<{ deleted: boolean }>(`/investigations/${investigationId}/items/${itemId}`, {
        method: 'DELETE',
      }),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['investigations', variables.investigationId] });
      queryClient.invalidateQueries({
        queryKey: ['investigations', variables.investigationId, 'timeline'],
      });
      queryClient.invalidateQueries({ queryKey: ['investigations'] });
    },
  });
}

export function useTogglePin() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ investigationId, itemId }: { investigationId: string; itemId: string }) =>
      apiClient<InvestigationItem>(`/investigations/${investigationId}/items/${itemId}/pin`, {
        method: 'PUT',
      }),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['investigations', variables.investigationId] });
    },
  });
}

export function useAddNote() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      investigationId,
      content,
      author,
    }: {
      investigationId: string;
      content: string;
      author?: string;
    }) =>
      apiClient<InvestigationNote>(`/investigations/${investigationId}/notes`, {
        method: 'POST',
        body: { content, author },
      }),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['investigations', variables.investigationId] });
      queryClient.invalidateQueries({
        queryKey: ['investigations', variables.investigationId, 'timeline'],
      });
      queryClient.invalidateQueries({ queryKey: ['investigations'] });
    },
  });
}
