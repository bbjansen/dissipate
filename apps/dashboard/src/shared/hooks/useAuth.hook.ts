import { useAuthStore, CommunityUser } from '@/shared/stores/auth.store';

export type UserRole = 'analyst' | 'guardian' | 'staff' | 'public' | 'community';

export interface AuthUser {
  id: string;
  email?: string;
  role: UserRole;
  display_name?: string;
  trust_score_band?: string;
  x_handle?: string;
  x_avatar_url?: string;
  collector_tier?: number;
  token_balance?: number;
}

export function useAuth() {
  const { user, isAuthenticated, isLoading } = useAuthStore();

  const authUser: AuthUser | undefined = user
    ? {
        id: user.id,
        role: user.role as UserRole,
        display_name: user.x_display_name ?? user.x_handle,
        x_handle: user.x_handle,
        x_avatar_url: user.x_avatar_url,
        collector_tier: user.collector_tier,
        token_balance: user.token_balance,
      }
    : undefined;

  return {
    data: authUser,
    isAuthenticated,
    isLoading,
    isError: false,
    error: null,
  };
}

export type { CommunityUser };
