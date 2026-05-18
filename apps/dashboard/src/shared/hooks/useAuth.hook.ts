import { useQuery } from '@tanstack/react-query'

export type UserRole = 'analyst' | 'guardian' | 'staff' | 'public'

export interface AuthUser {
  id: string
  email: string
  role: UserRole
  trust_score: number
}

async function fetchMe(): Promise<AuthUser> {
  const res = await fetch('/api/me', { credentials: 'include' })
  if (!res.ok) throw new Error('Unauthenticated')
  return res.json()
}

export function useAuth() {
  return useQuery<AuthUser>({
    queryKey: ['me'],
    queryFn: fetchMe,
    retry: false,
    staleTime: 60_000,
  })
}
