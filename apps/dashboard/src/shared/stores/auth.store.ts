import { create } from 'zustand';
import { apiClient, getAccessToken, setTokens, clearTokens } from '@/shared/api/api.client';

export interface CommunityUser {
  id: string;
  x_user_id: string;
  x_handle: string;
  x_display_name?: string;
  x_avatar_url?: string;
  x_banner_url?: string;
  x_bio?: string;
  x_location?: string;
  x_website_url?: string;
  x_verified?: boolean;
  x_followers_count?: number;
  x_following_count?: number;
  x_tweet_count?: number;
  role: string;
  collector_tier: number;
  token_balance: number;
  preferences: Record<string, unknown>;
}

interface AuthState {
  user: CommunityUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;

  hydrate: () => Promise<void>;
  connectWithX: () => void;
  handleCallback: (code: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  migratePreferences: () => Promise<void>;
}

const GUEST_PREFS_KEYS = [
  'sidebar_collapsed',
  'theme',
  'last_viewed_page',
  'table_sort_preferences',
] as const;

function collectGuestPreferences(): Record<string, unknown> {
  if (typeof window === 'undefined') return {};
  const prefs: Record<string, unknown> = {};
  for (const key of GUEST_PREFS_KEYS) {
    const val = localStorage.getItem(`dissipate_guest_${key}`);
    if (val !== null) {
      try {
        prefs[key] = JSON.parse(val);
      } catch {
        prefs[key] = val;
      }
    }
  }
  return prefs;
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000';

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  isAuthenticated: false,
  isLoading: true,

  hydrate: async () => {
    const token = getAccessToken();
    if (!token) {
      set({ isLoading: false });
      return;
    }

    try {
      // apiClient auto-refreshes on 401 via tryRefresh() before throwing
      const user = await apiClient<CommunityUser>('/auth/x/me');
      set({ user, isAuthenticated: true, isLoading: false });
    } catch {
      clearTokens();
      set({ user: null, isAuthenticated: false, isLoading: false });
    }
  },

  connectWithX: () => {
    if (typeof window === 'undefined') return;
    sessionStorage.setItem('dissipate_return_url', window.location.pathname);
    window.location.href = `${API_BASE}/v1/auth/x`;
  },

  handleCallback: async (code: string) => {
    const res = await fetch(`${API_BASE}/v1/auth/x/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    });

    if (!res.ok) throw new Error('Failed to exchange code');

    const { access_token, refresh_token } = await res.json();
    setTokens(access_token, refresh_token);

    const user = await apiClient<CommunityUser>('/auth/x/me');
    set({ user, isAuthenticated: true, isLoading: false });

    await get().migratePreferences();
  },

  logout: async () => {
    try {
      await apiClient('/auth/x/logout', { method: 'POST' });
    } catch {
      /* best effort */
    }
    clearTokens();
    set({ user: null, isAuthenticated: false });
  },

  refreshProfile: async () => {
    try {
      const user = await apiClient<CommunityUser>('/auth/x/me');
      set({ user });
    } catch {
      /* ignore */
    }
  },

  migratePreferences: async () => {
    const prefs = collectGuestPreferences();
    if (Object.keys(prefs).length === 0) return;
    try {
      await apiClient('/auth/x/preferences', {
        method: 'PATCH',
        body: { preferences: prefs },
      });
      for (const key of GUEST_PREFS_KEYS) {
        localStorage.removeItem(`dissipate_guest_${key}`);
      }
    } catch {
      /* non-critical */
    }
  },
}));
