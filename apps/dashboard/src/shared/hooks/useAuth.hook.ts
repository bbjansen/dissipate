import { useQuery } from '@tanstack/react-query'
import { apiClient } from '@/shared/api/api.client'

export type UserRole = 'analyst' | 'guardian' | 'staff' | 'public'

export interface AuthUser {
  id: string
  email?: string
  role: UserRole
  display_name?: string
  trust_score_band?: string
}

export function useAuth() {
  return useQuery<AuthUser>({
    queryKey: ['me'],
    queryFn: () => apiClient<AuthUser>('/auth/me'),
    retry: false,
    staleTime: 60_000,
  })
}
