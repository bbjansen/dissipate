import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/shared/api/api.client';
import type { LayoutProfile } from '@/shared/hooks/use-layout-profiles.hook';

interface LayoutProfilesResponse {
  user: LayoutProfile[];
  defaults: LayoutProfile[];
  shared: LayoutProfile[];
}

export interface UseGlobalProfilesResult {
  grouped: Record<string, LayoutProfile[]>;
  isLoading: boolean;
  count: number;
}

export function useGlobalProfiles(): UseGlobalProfilesResult {
  const { data, isLoading } = useQuery<LayoutProfilesResponse>({
    queryKey: ['layout-profiles', 'all-pages'],
    queryFn: () => apiClient<LayoutProfilesResponse>('/layout-profiles'),
    staleTime: 30_000,
  });

  const allProfiles = [
    ...(data?.user ?? []),
    ...(data?.defaults ?? []),
    ...(data?.shared ?? []),
  ].filter((p) => p.page !== 'workspace');

  const seen = new Set<string>();
  const deduped = allProfiles.filter((p) => {
    if (seen.has(p.id)) return false;
    seen.add(p.id);
    return true;
  });

  const grouped = deduped.reduce<Record<string, LayoutProfile[]>>((acc, p) => {
    const key = p.page;
    if (!acc[key]) acc[key] = [];
    acc[key].push(p);
    return acc;
  }, {});

  return { grouped, isLoading, count: deduped.length };
}
