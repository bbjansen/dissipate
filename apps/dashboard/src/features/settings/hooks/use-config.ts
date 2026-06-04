import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/shared/api/api.client';

export interface ConfigRow {
  key: string;
  value: unknown;
  category: string;
  description: string | null;
}

export function useConfigList(category?: string) {
  const qs = category ? `?category=${encodeURIComponent(category)}` : '';
  return useQuery<ConfigRow[]>({
    queryKey: ['config', category ?? '__all__'],
    queryFn: () => apiClient<ConfigRow[]>(`/config${qs}`),
    staleTime: 30_000,
  });
}

export function useConfigValue(key: string) {
  return useQuery<ConfigRow>({
    queryKey: ['config', 'key', key],
    queryFn: () => apiClient<ConfigRow>(`/config/${encodeURIComponent(key)}`),
    staleTime: 30_000,
    enabled: !!key,
  });
}

export function useUpdateConfig() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      key,
      value,
      description,
    }: {
      key: string;
      value: unknown;
      description?: string;
    }) =>
      apiClient<ConfigRow>(`/config/${encodeURIComponent(key)}`, {
        method: 'PUT',
        body: { value, ...(description !== undefined ? { description } : {}) },
      }),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['config'] });
      queryClient.invalidateQueries({
        queryKey: ['config', 'key', variables.key],
      });
    },
  });
}
