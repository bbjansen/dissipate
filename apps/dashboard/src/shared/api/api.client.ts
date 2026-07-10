/** The API origin the dashboard talks to. Exported so the extension handshake
 *  can push the *same* base into the extension (it then targets the same
 *  backend the dashboard uses — no manual URL config). */
export const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000';
const API_PREFIX = '/v1';

const TOKEN_KEY = 'dissipate_access_token';
const REFRESH_KEY = 'dissipate_refresh_token';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export function getAccessToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function getRefreshToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(REFRESH_KEY);
}

export function setTokens(access: string, refresh: string): void {
  localStorage.setItem(TOKEN_KEY, access);
  localStorage.setItem(REFRESH_KEY, refresh);
}

export function clearTokens(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
}

export async function apiClient<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, headers = {} } = options;
  const token = getAccessToken();
  const authHeaders: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};

  const fetchOptions: RequestInit = {
    method,
    credentials: 'include',
    headers: { ...authHeaders, ...headers },
  };
  if (body !== undefined) {
    fetchOptions.headers = {
      ...(fetchOptions.headers as Record<string, string>),
      'Content-Type': 'application/json',
    };
    fetchOptions.body = JSON.stringify(body);
  }
  const versionedPath = path.startsWith('/v1/') ? path : `${API_PREFIX}${path}`;
  const res = await fetch(`${BASE_URL}${versionedPath}`, fetchOptions);

  if (res.status === 401 && token) {
    const refreshed = await tryRefresh();
    if (refreshed) return apiClient<T>(path, options);
    clearTokens();
  }

  if (!res.ok) {
    const data = await res.json().catch(() => ({ message: res.statusText }));
    throw new ApiError(res.status, data.message ?? res.statusText);
  }
  const text = await res.text();
  if (!text) return undefined as unknown as T;
  return JSON.parse(text) as T;
}

async function tryRefresh(): Promise<boolean> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return false;

  const endpoints = [
    `${BASE_URL}${API_PREFIX}/auth/x/refresh`,
    `${BASE_URL}${API_PREFIX}/auth/refresh`,
  ];

  for (const endpoint of endpoints) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });
      if (!res.ok) continue;
      const data = await res.json();
      setTokens(data.access_token, data.refresh_token);
      return true;
    } catch {
      continue;
    }
  }

  return false;
}
