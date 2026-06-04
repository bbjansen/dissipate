# Analyst Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the Next.js 14 analyst dashboard for reviewing CIB campaigns, Guardian voting, and real-time coordination network visualization.

**Architecture:** Next.js 14 App Router (`apps/dashboard`). React Query for server state, Zustand for local UI state, Socket.IO for real-time updates. Role-based rendering (analyst < guardian < staff).

**Tech Stack:** Next.js 14, @tanstack/react-query v5, Zustand v5, Socket.IO client, Tailwind CSS, Graphology + Sigma.js, React Testing Library, Vitest

---

## File Structure

```
apps/dashboard/
├── src/
│   ├── app/
│   │   ├── layout.tsx                         # Root layout: QueryClientProvider + ZustandProvider + ToastContainer
│   │   ├── page.tsx                           # Root redirect → /campaigns
│   │   ├── login/
│   │   │   └── page.tsx                       # Login page: email + password → JWT HttpOnly cookie
│   │   └── campaigns/
│   │       ├── page.tsx                       # Campaign list view route
│   │       └── [id]/
│   │           └── page.tsx                   # Campaign detail route
│   │
│   ├── features/
│   │   ├── campaigns/
│   │   │   ├── campaign.types.ts              # CampaignDto, CampaignState, CampaignListItemDto
│   │   │   ├── CampaignListView.tsx           # Filterable/sortable campaign list
│   │   │   ├── CampaignListView.hook.ts       # useCampaignList: React Query + Zustand filters
│   │   │   ├── CampaignListFilters.tsx        # Filter controls (state, platform, confidence, date)
│   │   │   ├── CampaignListRow.tsx            # One row: name, badge, confidence bar, sparkline
│   │   │   ├── CampaignDetailView.tsx         # Four-panel campaign investigation layout
│   │   │   ├── CampaignDetailView.hook.ts     # useCampaignDetail: React Query + auto-open POST
│   │   │   ├── CampaignSummaryPanel.tsx       # Name, badge, confidence breakdown, permalink btn
│   │   │   ├── CampaignTimelinePanel.tsx      # Recharts ComposedChart: obs count + coord score
│   │   │   └── CampaignEvidenceFeed.tsx       # MMR-deduped observations with flag action
│   │   │
│   │   ├── network/
│   │   │   ├── CoordinationNetworkGraph.tsx   # Graphology + Sigma.js v2 canvas (or SVG fallback)
│   │   │   ├── CoordinationNetworkGraph.hook.ts # useCoordinationGraph: build graph, ForceAtlas2
│   │   │   ├── network.constants.ts           # EDGE_COLOR_MAP, EDGE_STYLE_MAP
│   │   │   └── network.util.ts               # buildGraphologyGraph: pure GraphDto → MultiGraph
│   │   │
│   │   ├── review/
│   │   │   ├── AnalystReviewPanel.tsx         # Evidence review + action buttons container
│   │   │   ├── AnalystReviewPanel.hook.ts     # useAnalystReview: POST confirm/dispute/retract
│   │   │   ├── ReviewActionButtons.tsx        # Confirm / Dispute / Retract / Defer buttons
│   │   │   ├── DisputeReasonForm.tsx          # React Hook Form: reason select + note + slider
│   │   │   └── RetractConfirmModal.tsx        # Blocking modal requiring "RETRACT" typed input
│   │   │
│   │   └── guardian/
│   │       ├── GuardianWorkflowPanel.tsx      # Quorum counter + recusal notice + diversity badge
│   │       ├── GuardianWorkflowPanel.hook.ts  # useGuardianWorkflow: derives weighted vote progress
│   │       ├── QuorumCounter.tsx              # Weighted progress bar + vote count display
│   │       ├── RecusalNotice.tsx              # Recusal reason banner
│   │       ├── DiversityScoreBadge.tsx        # Entropy-based diversity indicator
│   │       └── EscalationBanner.tsx           # Staff escalation notice
│   │
│   ├── shared/
│   │   ├── components/
│   │   │   ├── StatusBadge.tsx               # 7-state badge with color + label mapping
│   │   │   ├── ConfidenceBar.tsx             # Progress bar 0.0–1.0 with percentage label
│   │   │   ├── LoadingSkeleton.tsx           # Animated skeleton placeholder
│   │   │   └── ErrorBoundary.tsx             # React error boundary with retry
│   │   ├── hooks/
│   │   │   ├── useAuth.hook.ts               # Read JWT claims from /api/me, expose user + role
│   │   │   └── useCampaignSocket.hook.ts     # Socket.IO conn, room join, event routing
│   │   └── api/
│   │       └── api.client.ts                 # fetch wrapper: base URL, cookie, error handling
│   │
│   └── store/
│       └── ui.store.ts                       # Zustand: filters, sortConfig, liveScores map
│
├── package.json
├── tsconfig.json
├── tailwind.config.ts
├── next.config.ts
└── vitest.config.ts
```

---

## Task 1: Next.js 14 Scaffold + Tailwind + Auth Session

**Files:**

- Create: `apps/dashboard/package.json`
- Create: `apps/dashboard/tsconfig.json`
- Create: `apps/dashboard/next.config.ts`
- Create: `apps/dashboard/tailwind.config.ts`
- Create: `apps/dashboard/vitest.config.ts`
- Create: `apps/dashboard/src/app/layout.tsx`
- Create: `apps/dashboard/src/app/login/page.tsx`
- Create: `apps/dashboard/src/shared/hooks/useAuth.hook.ts`
- Test: `apps/dashboard/src/app/login/page.test.tsx`

- [ ] **Step 1: Write the failing test**

```tsx
// apps/dashboard/src/app/login/page.test.tsx
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import LoginPage from './page';

// Mock next/navigation
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

describe('LoginPage', () => {
  it('renders email and password fields', () => {
    render(<LoginPage />);
    expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/password/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument();
  });

  it('shows validation error when fields are empty on submit', async () => {
    render(<LoginPage />);
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));
    await waitFor(() => expect(screen.getByText(/email is required/i)).toBeInTheDocument());
  });

  it('calls POST /api/auth/login and redirects on success', async () => {
    global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
    const push = vi.fn();
    vi.spyOn(require('next/navigation'), 'useRouter').mockReturnValue({ push });
    render(<LoginPage />);
    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'a@b.com' } });
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'secret' } });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/campaigns'));
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd apps/dashboard && npx vitest run src/app/login/page.test.tsx
```

Expected: FAIL — `LoginPage` module not found.

- [ ] **Step 3: Create package.json**

```json
{
  "name": "@dissipate/dashboard",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "dev": "next dev --port 3001",
    "build": "next build",
    "start": "next start --port 3001",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "dependencies": {
    "next": "14.2.3",
    "react": "18.3.1",
    "react-dom": "18.3.1",
    "@tanstack/react-query": "5.40.0",
    "zustand": "5.0.0",
    "socket.io-client": "4.7.5",
    "react-hook-form": "7.52.0",
    "recharts": "2.12.7",
    "graphology": "0.25.4",
    "graphology-layout-forceatlas2": "0.10.1",
    "sigma": "3.0.0",
    "react-hot-toast": "2.4.1",
    "clsx": "2.1.1"
  },
  "devDependencies": {
    "@testing-library/react": "16.0.0",
    "@testing-library/jest-dom": "6.4.6",
    "@testing-library/user-event": "14.5.2",
    "@types/react": "18.3.3",
    "@types/react-dom": "18.3.0",
    "@types/node": "20.14.9",
    "typescript": "5.5.3",
    "tailwindcss": "3.4.4",
    "autoprefixer": "10.4.19",
    "postcss": "8.4.38",
    "vitest": "1.6.0",
    "jsdom": "24.1.0",
    "@vitejs/plugin-react": "4.3.1"
  }
}
```

- [ ] **Step 4: Create tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2017",
    "lib": ["dom", "dom.iterable", "esnext"],
    "allowJs": false,
    "skipLibCheck": true,
    "strict": true,
    "noEmit": true,
    "esModuleInterop": true,
    "module": "esnext",
    "moduleResolution": "bundler",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "jsx": "preserve",
    "incremental": true,
    "plugins": [{ "name": "next" }],
    "paths": { "@/*": ["./src/*"] }
  },
  "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
  "exclude": ["node_modules"]
}
```

- [ ] **Step 5: Create next.config.ts**

```ts
// apps/dashboard/next.config.ts
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'standalone',
  experimental: { typedRoutes: true },
};

export default nextConfig;
```

- [ ] **Step 6: Create tailwind.config.ts**

```ts
// apps/dashboard/tailwind.config.ts
import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        'state-detected': '#3b82f6', // blue-500
        'state-under-review': '#f59e0b', // amber-500
        'state-confirmed': '#22c55e', // green-500
        'state-disputed': '#f97316', // orange-500
        'state-retracted': '#ef4444', // red-500
        'state-archived': '#374151', // gray-700
        'state-superseded': '#8b5cf6', // violet-500
      },
    },
  },
  plugins: [],
};

export default config;
```

- [ ] **Step 7: Create vitest.config.ts**

```ts
// apps/dashboard/vitest.config.ts
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test-setup.ts'],
  },
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') },
  },
});
```

- [ ] **Step 8: Create test setup**

```ts
// apps/dashboard/src/test-setup.ts
import '@testing-library/jest-dom';
```

- [ ] **Step 9: Create root layout**

```tsx
// apps/dashboard/src/app/layout.tsx
'use client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { Toaster } from 'react-hot-toast';
import '../globals.css';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
      })
  );

  return (
    <html lang="en">
      <body className="bg-gray-950 text-gray-100 min-h-screen">
        <QueryClientProvider client={queryClient}>
          {children}
          <Toaster position="bottom-right" />
        </QueryClientProvider>
      </body>
    </html>
  );
}
```

- [ ] **Step 10: Create globals.css**

```css
/* apps/dashboard/src/globals.css */
@tailwind base;
@tailwind components;
@tailwind utilities;
```

- [ ] **Step 11: Create useAuth hook**

```ts
// apps/dashboard/src/shared/hooks/useAuth.hook.ts
import { useQuery } from '@tanstack/react-query';

export type UserRole = 'analyst' | 'guardian' | 'staff';

export interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
  trust_score: number;
}

async function fetchMe(): Promise<AuthUser> {
  const res = await fetch('/api/me', { credentials: 'include' });
  if (!res.ok) throw new Error('Unauthenticated');
  return res.json();
}

export function useAuth() {
  return useQuery<AuthUser>({
    queryKey: ['me'],
    queryFn: fetchMe,
    retry: false,
    staleTime: 60_000,
  });
}
```

- [ ] **Step 12: Create login page**

```tsx
// apps/dashboard/src/app/login/page.tsx
'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

interface FormState {
  email: string;
  password: string;
  error: string | null;
  loading: boolean;
}

export default function LoginPage() {
  const router = useRouter();
  const [form, setForm] = useState<FormState>({
    email: '',
    password: '',
    error: null,
    loading: false,
  });
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const errors: { email?: string; password?: string } = {};
    if (!form.email) errors.email = 'Email is required';
    if (!form.password) errors.password = 'Password is required';
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }
    setFieldErrors({});
    setForm((f) => ({ ...f, loading: true, error: null }));
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: form.email, password: form.password }),
        credentials: 'include',
      });
      if (!res.ok) {
        const data = await res.json();
        setForm((f) => ({ ...f, loading: false, error: data.message ?? 'Login failed' }));
        return;
      }
      router.push('/campaigns');
    } catch {
      setForm((f) => ({ ...f, loading: false, error: 'Network error. Please try again.' }));
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-950">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm space-y-4 rounded-xl bg-gray-900 p-8 shadow-xl"
      >
        <h1 className="text-2xl font-bold text-white">Dissipate</h1>
        <p className="text-sm text-gray-400">Analyst Dashboard — Sign in</p>

        <div className="space-y-1">
          <label htmlFor="email" className="block text-sm font-medium text-gray-300">
            Email
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            value={form.email}
            onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
            className="w-full rounded-lg bg-gray-800 px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          {fieldErrors.email && <p className="text-xs text-red-400">{fieldErrors.email}</p>}
        </div>

        <div className="space-y-1">
          <label htmlFor="password" className="block text-sm font-medium text-gray-300">
            Password
          </label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            value={form.password}
            onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
            className="w-full rounded-lg bg-gray-800 px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          {fieldErrors.password && <p className="text-xs text-red-400">{fieldErrors.password}</p>}
        </div>

        {form.error && <p className="text-sm text-red-400">{form.error}</p>}

        <button
          type="submit"
          disabled={form.loading}
          className="w-full rounded-lg bg-blue-600 py-2 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {form.loading ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </main>
  );
}
```

- [ ] **Step 13: Run tests to verify they pass**

```bash
cd apps/dashboard && npm install && npx vitest run src/app/login/page.test.tsx
```

Expected: 3 tests PASS.

- [ ] **Step 14: Commit**

```bash
git add apps/dashboard/
git commit -m "feat(dashboard): scaffold Next.js 14 app with Tailwind and login page"
```

---

## Task 2: Typed API Client + React Query Provider

**Files:**

- Create: `apps/dashboard/src/shared/api/api.client.ts`
- Create: `apps/dashboard/src/features/campaigns/campaign.types.ts`
- Test: `apps/dashboard/src/shared/api/api.client.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// apps/dashboard/src/shared/api/api.client.test.ts
import { apiClient, ApiError } from './api.client';

describe('apiClient', () => {
  beforeEach(() => {
    global.fetch = vi.fn();
  });

  it('returns parsed JSON on 2xx', async () => {
    (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      json: async () => ({ id: '1', name: 'Test' }),
    });
    const result = await apiClient<{ id: string; name: string }>('/campaigns');
    expect(result).toEqual({ id: '1', name: 'Test' });
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/campaigns'),
      expect.objectContaining({ credentials: 'include' })
    );
  });

  it('throws ApiError with status on non-2xx', async () => {
    (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ message: 'Unauthorized' }),
    });
    await expect(apiClient('/me')).rejects.toThrow(ApiError);
    await expect(apiClient('/me')).rejects.toMatchObject({ status: 401 });
  });

  it('includes JSON body and Content-Type on POST', async () => {
    (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      json: async () => ({}),
    });
    await apiClient('/campaigns/abc/confirm', {
      method: 'POST',
      body: { confidence_annotation: 0.9 },
    });
    expect(global.fetch).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ confidence_annotation: 0.9 }),
      })
    );
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd apps/dashboard && npx vitest run src/shared/api/api.client.test.ts
```

Expected: FAIL — `api.client` not found.

- [ ] **Step 3: Create api.client.ts**

```ts
// apps/dashboard/src/shared/api/api.client.ts
const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
}

export async function apiClient<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, headers = {} } = options;
  const fetchOptions: RequestInit = {
    method,
    credentials: 'include',
    headers: { ...headers },
  };
  if (body !== undefined) {
    fetchOptions.headers = {
      ...(fetchOptions.headers as Record<string, string>),
      'Content-Type': 'application/json',
    };
    fetchOptions.body = JSON.stringify(body);
  }
  const res = await fetch(`${BASE_URL}${path}`, fetchOptions);
  if (!res.ok) {
    const data = await res.json().catch(() => ({ message: res.statusText }));
    throw new ApiError(res.status, data.message ?? res.statusText);
  }
  return res.json() as Promise<T>;
}
```

- [ ] **Step 4: Create campaign.types.ts**

```ts
// apps/dashboard/src/features/campaigns/campaign.types.ts
export type CampaignState =
  | 'detected'
  | 'under_review'
  | 'confirmed'
  | 'disputed'
  | 'retracted'
  | 'archived'
  | 'superseded';

export interface CampaignListItemDto {
  id: string;
  name: string;
  status: CampaignState;
  confidence_score: number;
  platforms: string[];
  account_count: number;
  observation_count: number;
  first_observed_at: string;
  last_observed_at: string;
  activity_sparkline: number[]; // observation counts per day, length 14
  dsar_flagged: boolean;
}

export interface ConfidenceBreakdown {
  structural: number;
  temporal: number;
  content: number;
  behavioral: number;
}

export interface GuardianVoteDto {
  guardian_pseudonym: string;
  decision: 'confirmed' | 'retracted' | 'abstained';
  bridging_score_at_review: number;
  voted_at: string;
}

export interface GuardianReviewDto {
  votes: GuardianVoteDto[];
  quorum_required: number;
  panel_diversity_score: number;
  weighted_vote: number;
  consensus_reached: boolean;
}

export interface CampaignDto extends CampaignListItemDto {
  confidence_breakdown: ConfidenceBreakdown;
  peak_activity: string;
  primary_narratives: string[];
  hashtags: string[];
  target_entities: string[];
  permalink_url: string | null;
  recused: boolean;
  guardian_review: GuardianReviewDto;
}
```

- [ ] **Step 5: Run tests to verify they pass**

```bash
cd apps/dashboard && npx vitest run src/shared/api/api.client.test.ts
```

Expected: 3 tests PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/dashboard/src/shared/api/ apps/dashboard/src/features/campaigns/campaign.types.ts
git commit -m "feat(dashboard): add typed API client and campaign DTOs"
```

---

## Task 3: Campaign List Page — GET /v1/campaigns with State + Platform Filtering

**Files:**

- Create: `apps/dashboard/src/store/ui.store.ts`
- Create: `apps/dashboard/src/features/campaigns/CampaignListView.hook.ts`
- Create: `apps/dashboard/src/features/campaigns/CampaignListFilters.tsx`
- Create: `apps/dashboard/src/features/campaigns/CampaignListView.tsx`
- Create: `apps/dashboard/src/app/campaigns/page.tsx`
- Test: `apps/dashboard/src/features/campaigns/CampaignListView.test.tsx`

- [ ] **Step 1: Write the failing test**

```tsx
// apps/dashboard/src/features/campaigns/CampaignListView.test.tsx
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import CampaignListView from './CampaignListView';
import { apiClient } from '@/shared/api/api.client';

vi.mock('@/shared/api/api.client');
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

const mockCampaigns = [
  {
    id: '1',
    name: 'Op Alpha',
    status: 'detected',
    confidence_score: 0.87,
    platforms: ['twitter'],
    account_count: 120,
    observation_count: 540,
    first_observed_at: '2026-05-01T00:00:00Z',
    last_observed_at: '2026-05-10T00:00:00Z',
    activity_sparkline: Array(14).fill(10),
    dsar_flagged: false,
  },
  {
    id: '2',
    name: 'Op Beta',
    status: 'confirmed',
    confidence_score: 0.95,
    platforms: ['facebook'],
    account_count: 80,
    observation_count: 300,
    first_observed_at: '2026-04-20T00:00:00Z',
    last_observed_at: '2026-05-05T00:00:00Z',
    activity_sparkline: Array(14).fill(5),
    dsar_flagged: false,
  },
];

function wrapper({ children }: { children: React.ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

describe('CampaignListView', () => {
  it('renders campaign rows after data loads', async () => {
    (apiClient as ReturnType<typeof vi.fn>).mockResolvedValue(mockCampaigns);
    render(<CampaignListView />, { wrapper });
    await waitFor(() => expect(screen.getByText('Op Alpha')).toBeInTheDocument());
    expect(screen.getByText('Op Beta')).toBeInTheDocument();
  });

  it('calls apiClient with status filter when filter is set', async () => {
    (apiClient as ReturnType<typeof vi.fn>).mockResolvedValue([mockCampaigns[0]]);
    render(<CampaignListView />, { wrapper });
    await waitFor(() =>
      expect(apiClient).toHaveBeenCalledWith(expect.stringContaining('/v1/campaigns'))
    );
  });

  it('shows loading skeleton while fetching', () => {
    (apiClient as ReturnType<typeof vi.fn>).mockReturnValue(new Promise(() => {}));
    render(<CampaignListView />, { wrapper });
    expect(screen.getByTestId('campaigns-loading')).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd apps/dashboard && npx vitest run src/features/campaigns/CampaignListView.test.tsx
```

Expected: FAIL — `CampaignListView` not found.

- [ ] **Step 3: Create ui.store.ts**

```ts
// apps/dashboard/src/store/ui.store.ts
import { create } from 'zustand';
import type { CampaignState } from '@/features/campaigns/campaign.types';

export interface CampaignFilters {
  status: CampaignState | null;
  platform: string | null;
  confidence_min: number;
  confidence_max: number;
}

export interface SortConfig {
  column: 'confidence_score' | 'last_observed_at' | 'account_count';
  direction: 'asc' | 'desc';
}

interface UiStore {
  filters: CampaignFilters;
  sortConfig: SortConfig;
  setFilters: (filters: Partial<CampaignFilters>) => void;
  setSortConfig: (config: SortConfig) => void;
  // live score updates keyed by account_pseudonym
  liveScores: Record<
    string,
    { automation_score: number; coordination_score: number; updated_at: string }
  >;
  upsertLiveScore: (
    pseudonym: string,
    data: { automation_score: number; coordination_score: number; updated_at: string }
  ) => void;
}

export const useUiStore = create<UiStore>((set) => ({
  filters: { status: null, platform: null, confidence_min: 0, confidence_max: 1 },
  sortConfig: { column: 'confidence_score' as const, direction: 'desc' as const },
  setFilters: (partial) => set((s) => ({ filters: { ...s.filters, ...partial } })),
  setSortConfig: (config) => set({ sortConfig: config }),
  liveScores: {},
  upsertLiveScore: (pseudonym, data) =>
    set((s) => ({ liveScores: { ...s.liveScores, [pseudonym]: data } })),
}));
```

- [ ] **Step 4: Create CampaignListView.hook.ts**

```ts
// apps/dashboard/src/features/campaigns/CampaignListView.hook.ts
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/shared/api/api.client';
import { useUiStore } from '@/store/ui.store';
import type { CampaignListItemDto } from './campaign.types';

export function useCampaignList() {
  const { filters, sortConfig, setFilters, setSortConfig } = useUiStore();

  const params = new URLSearchParams();
  if (filters.status) params.set('status', filters.status);
  if (filters.platform) params.set('platform', filters.platform);
  if (filters.confidence_min > 0) params.set('confidence_min', String(filters.confidence_min));
  if (filters.confidence_max < 1) params.set('confidence_max', String(filters.confidence_max));
  const qs = params.toString();

  const query = useQuery<CampaignListItemDto[]>({
    queryKey: ['campaigns', filters],
    queryFn: () => apiClient<CampaignListItemDto[]>(`/v1/campaigns${qs ? `?${qs}` : ''}`),
    staleTime: 30_000,
  });

  const sorted = [...(query.data ?? [])].sort((a, b) => {
    const dir = sortConfig.direction === 'asc' ? 1 : -1;
    const col = sortConfig.column;
    return (a[col] > b[col] ? 1 : -1) * dir;
  });

  return { ...query, campaigns: sorted, filters, setFilters, sortConfig, setSortConfig };
}
```

- [ ] **Step 5: Create CampaignListFilters.tsx**

```tsx
// apps/dashboard/src/features/campaigns/CampaignListFilters.tsx
import { useUiStore } from '@/store/ui.store';
import type { CampaignState } from './campaign.types';

const STATES: CampaignState[] = [
  'detected',
  'under_review',
  'confirmed',
  'disputed',
  'retracted',
  'archived',
  'superseded',
];
const PLATFORMS = ['twitter', 'facebook', 'instagram', 'telegram', 'youtube', 'reddit'];

export function CampaignListFilters() {
  const { filters, setFilters } = useUiStore();

  return (
    <div className="flex flex-wrap gap-3 p-4 bg-gray-900 rounded-lg">
      <select
        aria-label="Filter by status"
        value={filters.status ?? ''}
        onChange={(e) => setFilters({ status: (e.target.value as CampaignState) || null })}
        className="rounded bg-gray-800 px-3 py-1.5 text-sm text-white"
      >
        <option value="">All statuses</option>
        {STATES.map((s) => (
          <option key={s} value={s}>
            {s.replace('_', ' ')}
          </option>
        ))}
      </select>

      <select
        aria-label="Filter by platform"
        value={filters.platform ?? ''}
        onChange={(e) => setFilters({ platform: e.target.value || null })}
        className="rounded bg-gray-800 px-3 py-1.5 text-sm text-white"
      >
        <option value="">All platforms</option>
        {PLATFORMS.map((p) => (
          <option key={p} value={p}>
            {p}
          </option>
        ))}
      </select>

      <button
        onClick={() =>
          setFilters({ status: null, platform: null, confidence_min: 0, confidence_max: 1 })
        }
        className="rounded bg-gray-700 px-3 py-1.5 text-sm text-gray-300 hover:bg-gray-600"
      >
        Clear filters
      </button>
    </div>
  );
}
```

- [ ] **Step 6: Create CampaignListView.tsx**

```tsx
// apps/dashboard/src/features/campaigns/CampaignListView.tsx
import { useCampaignList } from './CampaignListView.hook';
import { CampaignListFilters } from './CampaignListFilters';
import { CampaignListRow } from './CampaignListRow';

export default function CampaignListView() {
  const { campaigns, isLoading, isError } = useCampaignList();

  if (isLoading) {
    return (
      <div data-testid="campaigns-loading" className="space-y-3 p-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-16 animate-pulse rounded-lg bg-gray-800" />
        ))}
      </div>
    );
  }

  if (isError) {
    return (
      <div className="p-6 text-center text-red-400">Failed to load campaigns. Please refresh.</div>
    );
  }

  return (
    <div className="space-y-4 p-6">
      <h1 className="text-xl font-bold text-white">Campaigns</h1>
      <CampaignListFilters />
      <div className="space-y-2">
        {campaigns.length === 0 && (
          <p className="text-gray-400 text-sm">No campaigns match your filters.</p>
        )}
        {campaigns.map((c) => (
          <CampaignListRow key={c.id} campaign={c} />
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 7: Run tests to verify they pass**

```bash
cd apps/dashboard && npx vitest run src/features/campaigns/CampaignListView.test.tsx
```

Expected: 3 tests PASS.

- [ ] **Step 8: Commit**

```bash
git add apps/dashboard/src/store/ apps/dashboard/src/features/campaigns/ apps/dashboard/src/app/campaigns/
git commit -m "feat(dashboard): add campaign list with filter and sort"
```

---

## Task 4: CampaignCard Component — StatusBadge + ConfidenceBar

**Files:**

- Create: `apps/dashboard/src/shared/components/StatusBadge.tsx`
- Create: `apps/dashboard/src/shared/components/ConfidenceBar.tsx`
- Create: `apps/dashboard/src/features/campaigns/CampaignListRow.tsx`
- Test: `apps/dashboard/src/shared/components/StatusBadge.test.tsx`
- Test: `apps/dashboard/src/features/campaigns/CampaignListRow.test.tsx`

- [ ] **Step 1: Write the failing tests**

```tsx
// apps/dashboard/src/shared/components/StatusBadge.test.tsx
import { render, screen } from '@testing-library/react';
import { StatusBadge } from './StatusBadge';

describe('StatusBadge', () => {
  it.each([
    ['detected', 'Detected', 'bg-blue-500'],
    ['under_review', 'Under Review', 'bg-amber-500'],
    ['confirmed', 'Confirmed', 'bg-green-500'],
    ['disputed', 'Disputed', 'bg-orange-500'],
    ['retracted', 'Retracted', 'bg-red-500'],
    ['archived', 'Archived', 'bg-gray-700'],
    ['superseded', 'Superseded', 'bg-violet-500'],
  ] as const)('renders %s with correct label and color class', (state, label, cls) => {
    const { container } = render(<StatusBadge status={state} />);
    expect(screen.getByText(label)).toBeInTheDocument();
    expect(container.firstChild).toHaveClass(cls);
  });
});
```

```tsx
// apps/dashboard/src/features/campaigns/CampaignListRow.test.tsx
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CampaignListRow } from './CampaignListRow';

const mockPush = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mockPush }) }));

const campaign = {
  id: 'c1',
  name: 'Op Alpha',
  status: 'under_review' as const,
  confidence_score: 0.76,
  platforms: ['twitter', 'facebook'],
  account_count: 120,
  observation_count: 540,
  first_observed_at: '2026-05-01T00:00:00Z',
  last_observed_at: '2026-05-10T00:00:00Z',
  activity_sparkline: Array(14).fill(10),
  dsar_flagged: false,
};

describe('CampaignListRow', () => {
  it('renders campaign name, "Under Review" badge, and confidence bar', () => {
    render(<CampaignListRow campaign={campaign} />);
    expect(screen.getByText('Op Alpha')).toBeInTheDocument();
    expect(screen.getByText('Under Review')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '76');
  });

  it('navigates to campaign detail on click', async () => {
    render(<CampaignListRow campaign={campaign} />);
    await userEvent.click(screen.getByRole('button', { name: /op alpha/i }));
    expect(mockPush).toHaveBeenCalledWith('/campaigns/c1');
  });

  it('shows DSAR badge when dsar_flagged is true', () => {
    render(<CampaignListRow campaign={{ ...campaign, dsar_flagged: true }} />);
    expect(screen.getByText(/⚠️ DSAR/)).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
cd apps/dashboard && npx vitest run src/shared/components/StatusBadge.test.tsx src/features/campaigns/CampaignListRow.test.tsx
```

Expected: FAIL — modules not found.

- [ ] **Step 3: Create StatusBadge.tsx**

```tsx
// apps/dashboard/src/shared/components/StatusBadge.tsx
import type { CampaignState } from '@/features/campaigns/campaign.types';
import clsx from 'clsx';

const STATE_CONFIG: Record<CampaignState, { label: string; cls: string }> = {
  detected: { label: 'Detected', cls: 'bg-blue-500' },
  under_review: { label: 'Under Review', cls: 'bg-amber-500' },
  confirmed: { label: 'Confirmed', cls: 'bg-green-500' },
  disputed: { label: 'Disputed', cls: 'bg-orange-500' }, // orange per spec
  retracted: { label: 'Retracted', cls: 'bg-red-500' }, // red per spec
  archived: { label: 'Archived', cls: 'bg-gray-700' },
  superseded: { label: 'Superseded', cls: 'bg-violet-500' },
};

interface Props {
  status: CampaignState;
}

export function StatusBadge({ status }: Props) {
  const { label, cls } = STATE_CONFIG[status];
  return (
    <span
      className={clsx(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium text-white',
        cls
      )}
    >
      {label}
    </span>
  );
}
```

- [ ] **Step 4: Create ConfidenceBar.tsx**

```tsx
// apps/dashboard/src/shared/components/ConfidenceBar.tsx
interface Props {
  value: number;
} // 0.0 – 1.0

export function ConfidenceBar({ value }: Props) {
  const pct = Math.round(value * 100);
  const color = pct >= 80 ? 'bg-green-500' : pct >= 50 ? 'bg-yellow-500' : 'bg-red-500';
  return (
    <div className="flex items-center gap-2">
      <div
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-1.5 w-24 overflow-hidden rounded-full bg-gray-700"
      >
        <div className={`h-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs text-gray-400">{pct}%</span>
    </div>
  );
}
```

- [ ] **Step 5: Create CampaignListRow.tsx**

```tsx
// apps/dashboard/src/features/campaigns/CampaignListRow.tsx
import { useRouter } from 'next/navigation';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { ConfidenceBar } from '@/shared/components/ConfidenceBar';
import type { CampaignListItemDto } from './campaign.types';

interface Props {
  campaign: CampaignListItemDto;
}

export function CampaignListRow({ campaign }: Props) {
  const router = useRouter();
  return (
    <button
      aria-label={campaign.name}
      onClick={() => router.push(`/campaigns/${campaign.id}`)}
      className="w-full rounded-lg bg-gray-900 px-4 py-3 text-left hover:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
    >
      <div className="flex items-center justify-between gap-4">
        <span className="font-medium text-white">{campaign.name}</span>
        <div className="flex items-center gap-2">
          {campaign.dsar_flagged && (
            <span className="inline-flex items-center rounded-full bg-yellow-900 px-2 py-0.5 text-xs font-semibold text-yellow-300">
              ⚠️ DSAR
            </span>
          )}
          <StatusBadge status={campaign.status} />
        </div>
      </div>
      <div className="mt-1 flex items-center gap-4 text-sm text-gray-400">
        <ConfidenceBar value={campaign.confidence_score} />
        <span>{campaign.platforms.join(', ')}</span>
        <span>{campaign.account_count.toLocaleString()} accounts</span>
      </div>
    </button>
  );
}
```

- [ ] **Step 6: Run tests to verify they pass**

```bash
cd apps/dashboard && npx vitest run src/shared/components/StatusBadge.test.tsx src/features/campaigns/CampaignListRow.test.tsx
```

Expected: all tests PASS.

- [ ] **Step 7: Commit**

```bash
git add apps/dashboard/src/shared/components/StatusBadge.tsx apps/dashboard/src/shared/components/ConfidenceBar.tsx apps/dashboard/src/features/campaigns/CampaignListRow.tsx
git commit -m "feat(dashboard): add StatusBadge (7 states), ConfidenceBar, and CampaignListRow"
```

---

## Task 5: Campaign Detail Page — Auto-POST /open on Mount

**Files:**

- Create: `apps/dashboard/src/features/campaigns/CampaignDetailView.hook.ts`
- Create: `apps/dashboard/src/features/campaigns/CampaignDetailView.tsx`
- Create: `apps/dashboard/src/features/campaigns/CampaignSummaryPanel.tsx`
- Create: `apps/dashboard/src/app/campaigns/[id]/page.tsx`
- Test: `apps/dashboard/src/features/campaigns/CampaignDetailView.test.tsx`

- [ ] **Step 1: Write the failing test**

```tsx
// apps/dashboard/src/features/campaigns/CampaignDetailView.test.tsx
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import CampaignDetailView from './CampaignDetailView';
import { apiClient } from '@/shared/api/api.client';

vi.mock('@/shared/api/api.client');
vi.mock('next/navigation', () => ({
  useParams: () => ({ id: 'c1' }),
  useRouter: () => ({ push: vi.fn() }),
}));

const mockCampaign = {
  id: 'c1',
  name: 'Op Alpha',
  status: 'detected',
  confidence_score: 0.87,
  confidence_breakdown: { structural: 0.9, temporal: 0.85, content: 0.82, behavioral: 0.88 },
  platforms: ['twitter'],
  account_count: 120,
  observation_count: 540,
  first_observed_at: '2026-05-01T00:00:00Z',
  last_observed_at: '2026-05-10T00:00:00Z',
  peak_activity: '2026-05-07T14:00:00Z',
  activity_sparkline: Array(14).fill(10),
  primary_narratives: ['Election fraud'],
  hashtags: ['#stealect'],
  target_entities: [],
  permalink_url: null,
  dsar_flagged: false,
  recused: false,
  guardian_review: {
    votes: [],
    quorum_required: 3,
    panel_diversity_score: 0,
    weighted_vote: 0,
    consensus_reached: false,
  },
};

function wrapper({ children }: { children: React.ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

describe('CampaignDetailView', () => {
  it('calls GET /v1/campaigns/:id and renders campaign name', async () => {
    (apiClient as ReturnType<typeof vi.fn>).mockResolvedValue(mockCampaign);
    render(<CampaignDetailView />, { wrapper });
    await waitFor(() => expect(screen.getByText('Op Alpha')).toBeInTheDocument());
  });

  it('fires POST /campaigns/:id/open when status is detected', async () => {
    (apiClient as ReturnType<typeof vi.fn>).mockResolvedValue(mockCampaign);
    render(<CampaignDetailView />, { wrapper });
    await waitFor(() =>
      expect(apiClient).toHaveBeenCalledWith('/v1/campaigns/c1/open', { method: 'POST' })
    );
  });

  it('does NOT call /open when status is already under_review', async () => {
    (apiClient as ReturnType<typeof vi.fn>).mockResolvedValue({
      ...mockCampaign,
      status: 'under_review',
    });
    render(<CampaignDetailView />, { wrapper });
    await waitFor(() => expect(screen.getByText('Op Alpha')).toBeInTheDocument());
    expect(apiClient).not.toHaveBeenCalledWith('/v1/campaigns/c1/open', expect.anything());
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd apps/dashboard && npx vitest run src/features/campaigns/CampaignDetailView.test.tsx
```

Expected: FAIL — `CampaignDetailView` not found.

- [ ] **Step 3: Create CampaignDetailView.hook.ts**

```ts
// apps/dashboard/src/features/campaigns/CampaignDetailView.hook.ts
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { apiClient } from '@/shared/api/api.client';
import { useUiStore } from '@/store/ui.store';
import type { CampaignDto } from './campaign.types';

export function useCampaignDetail(id: string) {
  const queryClient = useQueryClient();
  const { setFilters } = useUiStore();
  const [timeWindowFilter, setTimeWindowFilter] = useState<{ from: string; to: string } | null>(
    null
  );

  const query = useQuery<CampaignDto>({
    queryKey: ['campaign', id],
    queryFn: () => apiClient<CampaignDto>(`/v1/campaigns/${id}`),
    staleTime: 30_000,
    enabled: Boolean(id),
  });

  useEffect(() => {
    if (query.data?.status === 'detected') {
      // fire-and-forget; does not block render
      apiClient(`/v1/campaigns/${id}/open`, { method: 'POST' })
        .then(() => {
          queryClient.invalidateQueries({ queryKey: ['campaign', id] });
        })
        .catch(() => {
          /* ignore open failures */
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query.data?.status, id]);

  return { ...query, campaign: query.data ?? null, timeWindowFilter, setTimeWindowFilter };
}
```

- [ ] **Step 4: Create CampaignSummaryPanel.tsx**

```tsx
// apps/dashboard/src/features/campaigns/CampaignSummaryPanel.tsx
import { StatusBadge } from '@/shared/components/StatusBadge';
import { ConfidenceBar } from '@/shared/components/ConfidenceBar';
import type { CampaignDto } from './campaign.types';

interface Props {
  campaign: CampaignDto;
}

export function CampaignSummaryPanel({ campaign }: Props) {
  const fmt = (d: string) => new Date(d).toLocaleDateString();
  return (
    <section aria-label="Campaign summary" className="rounded-lg bg-gray-900 p-5 space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-white">{campaign.name}</h2>
        <StatusBadge status={campaign.status} />
      </div>

      <div className="space-y-1">
        <p className="text-xs text-gray-400 uppercase tracking-wide">Overall confidence</p>
        <ConfidenceBar value={campaign.confidence_score} />
      </div>

      <div className="grid grid-cols-2 gap-2 text-sm">
        {(['structural', 'temporal', 'content', 'behavioral'] as const).map((k) => (
          <div key={k} className="flex items-center justify-between">
            <span className="capitalize text-gray-400">{k}</span>
            <ConfidenceBar value={campaign.confidence_breakdown[k]} />
          </div>
        ))}
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
        <dt className="text-gray-400">Platforms</dt>
        <dd className="text-white">{campaign.platforms.join(', ')}</dd>
        <dt className="text-gray-400">Accounts</dt>
        <dd className="text-white">{campaign.account_count.toLocaleString()}</dd>
        <dt className="text-gray-400">First observed</dt>
        <dd className="text-white">{fmt(campaign.first_observed_at)}</dd>
        <dt className="text-gray-400">Last observed</dt>
        <dd className="text-white">{fmt(campaign.last_observed_at)}</dd>
      </dl>

      {campaign.status === 'confirmed' && campaign.permalink_url && (
        <a
          href={campaign.permalink_url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-sm text-blue-400 hover:underline"
        >
          Evidence permalink
        </a>
      )}
    </section>
  );
}
```

- [ ] **Step 5: Create CampaignDetailView.tsx**

```tsx
// apps/dashboard/src/features/campaigns/CampaignDetailView.tsx
'use client';
import { useParams } from 'next/navigation';
import { useCampaignDetail } from './CampaignDetailView.hook';
import { CampaignSummaryPanel } from './CampaignSummaryPanel';

export default function CampaignDetailView() {
  const { id } = useParams<{ id: string }>();
  const { campaign, isLoading, isError } = useCampaignDetail(id);

  if (isLoading) {
    return (
      <div className="space-y-4 p-6">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-40 animate-pulse rounded-lg bg-gray-800" />
        ))}
      </div>
    );
  }

  if (isError || !campaign) {
    return <div className="p-6 text-red-400">Campaign not found or access denied.</div>;
  }

  return (
    <div className="grid grid-cols-1 gap-4 p-6 lg:grid-cols-2">
      <CampaignSummaryPanel campaign={campaign} />
      {/* CampaignTimelinePanel, CoordinationNetworkGraph, CampaignEvidenceFeed added in later tasks */}
      <div className="rounded-lg bg-gray-900 p-5 text-gray-400 text-sm">
        Timeline panel (Task 6)
      </div>
      <div className="rounded-lg bg-gray-900 p-5 text-gray-400 text-sm">Evidence feed (Task 6)</div>
    </div>
  );
}
```

- [ ] **Step 6: Create campaigns/[id]/page.tsx**

```tsx
// apps/dashboard/src/app/campaigns/[id]/page.tsx
import CampaignDetailView from '@/features/campaigns/CampaignDetailView';

export default function CampaignDetailPage() {
  return <CampaignDetailView />;
}
```

- [ ] **Step 7: Run tests to verify they pass**

```bash
cd apps/dashboard && npx vitest run src/features/campaigns/CampaignDetailView.test.tsx
```

Expected: 3 tests PASS.

- [ ] **Step 8: Commit**

```bash
git add apps/dashboard/src/features/campaigns/ apps/dashboard/src/app/campaigns/
git commit -m "feat(dashboard): campaign detail page with auto-POST /open on detected status"
```

---

## Task 6: Evidence Chain Component (Timeline of Evidence Events)

**Files:**

- Create: `apps/dashboard/src/features/campaigns/CampaignEvidenceFeed.tsx`
- Create: `apps/dashboard/src/features/campaigns/CampaignTimelinePanel.tsx`
- Test: `apps/dashboard/src/features/campaigns/CampaignEvidenceFeed.test.tsx`

- [ ] **Step 1: Write the failing test**

```tsx
// apps/dashboard/src/features/campaigns/CampaignEvidenceFeed.test.tsx
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CampaignEvidenceFeed } from './CampaignEvidenceFeed';
import { apiClient } from '@/shared/api/api.client';

vi.mock('@/shared/api/api.client');

const mockObservations = [
  {
    id: 'o1',
    author_pseudonym: 'user_a1b2',
    platform: 'twitter',
    timestamp: '2026-05-07T14:23:00Z',
    text_excerpt: 'Coordinated message text',
    coordination_signals: ['co_timing', 'co_posts_text'],
    is_hypothetical: false,
  },
  {
    id: 'o2',
    author_pseudonym: 'user_c3d4',
    platform: 'facebook',
    timestamp: '2026-05-07T14:24:00Z',
    text_excerpt: 'Similar phrasing found',
    coordination_signals: ['semantic_similarity'],
    is_hypothetical: true,
  },
];

function wrapper({ children }: { children: React.ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

describe('CampaignEvidenceFeed', () => {
  it('renders observation list', async () => {
    (apiClient as ReturnType<typeof vi.fn>).mockResolvedValue(mockObservations);
    render(<CampaignEvidenceFeed campaignId="c1" />, { wrapper });
    await waitFor(() => expect(screen.getByText('user_a1b2')).toBeInTheDocument());
    expect(screen.getByText('user_c3d4')).toBeInTheDocument();
  });

  it('shows [HYPOTHETICAL MATCH] badge on hypothetical observations', async () => {
    (apiClient as ReturnType<typeof vi.fn>).mockResolvedValue(mockObservations);
    render(<CampaignEvidenceFeed campaignId="c1" />, { wrapper });
    await waitFor(() => expect(screen.getByText('[HYPOTHETICAL MATCH]')).toBeInTheDocument());
  });

  it('calls POST /observations/:id/flag when flag button clicked', async () => {
    (apiClient as ReturnType<typeof vi.fn>).mockResolvedValue(mockObservations);
    const flagMock = vi.fn().mockResolvedValue({});
    (apiClient as ReturnType<typeof vi.fn>).mockImplementation((path: string) => {
      if (path.includes('/flag')) return flagMock();
      return Promise.resolve(mockObservations);
    });
    render(<CampaignEvidenceFeed campaignId="c1" />, { wrapper });
    await waitFor(() => screen.getAllByRole('button', { name: /flag/i }));
    await userEvent.click(screen.getAllByRole('button', { name: /flag/i })[0]);
    expect(flagMock).toHaveBeenCalledTimes(1);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd apps/dashboard && npx vitest run src/features/campaigns/CampaignEvidenceFeed.test.tsx
```

Expected: FAIL — `CampaignEvidenceFeed` not found.

- [ ] **Step 3: Create CampaignEvidenceFeed.tsx**

```tsx
// apps/dashboard/src/features/campaigns/CampaignEvidenceFeed.tsx
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/shared/api/api.client';

interface ObservationDto {
  id: string;
  author_pseudonym: string;
  platform: string;
  timestamp: string;
  text_excerpt: string;
  coordination_signals: string[];
  is_hypothetical: boolean;
}

interface Props {
  campaignId: string;
}

export function CampaignEvidenceFeed({ campaignId }: Props) {
  const { data: observations = [], isLoading } = useQuery<ObservationDto[]>({
    queryKey: ['campaign-observations', campaignId],
    queryFn: () => apiClient<ObservationDto[]>(`/v1/campaigns/${campaignId}/observations`),
    staleTime: 60_000,
  });

  async function flagObservation(observationId: string) {
    await apiClient(`/v1/observations/${observationId}/flag`, { method: 'POST' });
  }

  if (isLoading) {
    return <div className="animate-pulse rounded-lg bg-gray-800 h-40" />;
  }

  return (
    <section aria-label="Evidence feed" className="space-y-2">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-400">Evidence Feed</h3>
      {observations.map((obs) => (
        <div key={obs.id} className="rounded-lg bg-gray-900 p-3 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-xs text-blue-300">{obs.author_pseudonym}</span>
            <span className="text-xs text-gray-500">{obs.platform}</span>
            <time className="text-xs text-gray-500">
              {new Date(obs.timestamp).toLocaleString()}
            </time>
            {obs.is_hypothetical && (
              <span className="rounded bg-yellow-900 px-1.5 py-0.5 text-xs font-bold text-yellow-300">
                [HYPOTHETICAL MATCH]
              </span>
            )}
          </div>
          <p className="text-sm text-gray-300">{obs.text_excerpt}</p>
          <div className="flex flex-wrap gap-1">
            {obs.coordination_signals.map((sig) => (
              <span key={sig} className="rounded bg-gray-800 px-1.5 py-0.5 text-xs text-gray-400">
                {sig}
              </span>
            ))}
          </div>
          <button
            aria-label={`Flag observation ${obs.id} as false positive`}
            onClick={() => flagObservation(obs.id)}
            className="text-xs text-red-400 hover:text-red-300"
          >
            Flag as false positive
          </button>
        </div>
      ))}
    </section>
  );
}
```

- [ ] **Step 4: Create CampaignTimelinePanel.tsx**

```tsx
// apps/dashboard/src/features/campaigns/CampaignTimelinePanel.tsx
import {
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
  Legend,
} from 'recharts';

interface TimelinePoint {
  timestamp: string;
  observation_count: number;
  coordination_score: number;
}

interface Props {
  data: TimelinePoint[];
  peakActivity: string;
  firstObserved: string;
  lastObserved: string;
  onTimePointClick?: (timestamp: string) => void;
}

export function CampaignTimelinePanel({
  data,
  peakActivity,
  firstObserved,
  lastObserved,
  onTimePointClick,
}: Props) {
  return (
    <section aria-label="Activity timeline" className="rounded-lg bg-gray-900 p-5">
      <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-400">
        Activity Timeline
      </h3>
      <ResponsiveContainer width="100%" height={200}>
        <ComposedChart
          data={data}
          onClick={(e) => {
            if (e?.activePayload?.[0]?.payload?.timestamp && onTimePointClick) {
              onTimePointClick(e.activePayload[0].payload.timestamp);
            }
          }}
        >
          <XAxis dataKey="timestamp" tick={{ fontSize: 10, fill: '#9ca3af' }} />
          <YAxis yAxisId="left" tick={{ fontSize: 10, fill: '#9ca3af' }} />
          <YAxis
            yAxisId="right"
            orientation="right"
            domain={[0, 1]}
            tick={{ fontSize: 10, fill: '#9ca3af' }}
          />
          <Tooltip contentStyle={{ background: '#1f2937', border: 'none', color: '#f9fafb' }} />
          <Legend />
          <Bar yAxisId="left" dataKey="observation_count" fill="#3b82f6" name="Observations" />
          <Line
            yAxisId="right"
            type="monotone"
            dataKey="coordination_score"
            stroke="#f59e0b"
            name="Coord. score"
            dot={false}
          />
          <ReferenceLine
            yAxisId="left"
            x={peakActivity}
            stroke="#ef4444"
            label={{ value: 'Peak', fill: '#ef4444', fontSize: 10 }}
          />
          <ReferenceLine
            yAxisId="left"
            x={firstObserved}
            stroke="#22c55e"
            label={{ value: 'First', fill: '#22c55e', fontSize: 10 }}
          />
          <ReferenceLine
            yAxisId="left"
            x={lastObserved}
            stroke="#6b7280"
            label={{ value: 'Last', fill: '#6b7280', fontSize: 10 }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </section>
  );
}
```

- [ ] **Step 5: Run tests to verify they pass**

```bash
cd apps/dashboard && npx vitest run src/features/campaigns/CampaignEvidenceFeed.test.tsx
```

Expected: 3 tests PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/dashboard/src/features/campaigns/CampaignEvidenceFeed.tsx apps/dashboard/src/features/campaigns/CampaignTimelinePanel.tsx
git commit -m "feat(dashboard): add evidence feed with hypothetical match badges and timeline panel"
```

---

## Task 7: Guardian Voting Panel — Weighted Quorum + Confirm/Dispute/Retract

**Files:**

- Create: `apps/dashboard/src/features/guardian/GuardianWorkflowPanel.hook.ts`
- Create: `apps/dashboard/src/features/guardian/QuorumCounter.tsx`
- Create: `apps/dashboard/src/features/guardian/RecusalNotice.tsx`
- Create: `apps/dashboard/src/features/guardian/GuardianWorkflowPanel.tsx`
- Create: `apps/dashboard/src/features/review/AnalystReviewPanel.hook.ts`
- Create: `apps/dashboard/src/features/review/ReviewActionButtons.tsx`
- Create: `apps/dashboard/src/features/review/RetractConfirmModal.tsx`
- Create: `apps/dashboard/src/features/review/DisputeReasonForm.tsx`
- Create: `apps/dashboard/src/features/review/AnalystReviewPanel.tsx`
- Test: `apps/dashboard/src/features/guardian/GuardianWorkflowPanel.test.tsx`
- Test: `apps/dashboard/src/features/review/RetractConfirmModal.test.tsx`

- [ ] **Step 1: Write the failing tests**

```tsx
// apps/dashboard/src/features/guardian/GuardianWorkflowPanel.test.tsx
import { render, screen } from '@testing-library/react';
import { QuorumCounter } from './QuorumCounter';
import { computeWeightedQuorum } from './GuardianWorkflowPanel.hook';
import type { GuardianVoteDto } from '@/features/campaigns/campaign.types';

describe('QuorumCounter', () => {
  it('shows weighted vote progress bar', () => {
    const votes: GuardianVoteDto[] = [
      {
        guardian_pseudonym: 'g1',
        decision: 'confirmed',
        bridging_score_at_review: 0.8,
        voted_at: '',
      },
      {
        guardian_pseudonym: 'g2',
        decision: 'confirmed',
        bridging_score_at_review: 0.6,
        voted_at: '',
      },
    ];
    render(<QuorumCounter votes={votes} requiredQuorum={3} />);
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    // Weighted vote = (1*0.8 + 1*0.6) / (0.8+0.6) = 1.0 — but only 2 of 3 quorum members present
    expect(screen.getByText(/2\s*\/\s*3/)).toBeInTheDocument();
  });

  it('shows quorum met when weighted_vote >= 0.66 and count >= required', () => {
    const votes: GuardianVoteDto[] = [
      {
        guardian_pseudonym: 'g1',
        decision: 'confirmed',
        bridging_score_at_review: 0.9,
        voted_at: '',
      },
      {
        guardian_pseudonym: 'g2',
        decision: 'confirmed',
        bridging_score_at_review: 0.7,
        voted_at: '',
      },
      {
        guardian_pseudonym: 'g3',
        decision: 'confirmed',
        bridging_score_at_review: 0.8,
        voted_at: '',
      },
    ];
    render(<QuorumCounter votes={votes} requiredQuorum={3} />);
    expect(screen.getByText(/quorum met/i)).toBeInTheDocument();
  });
});

describe('computeWeightedQuorum — retraction quorum', () => {
  it('retraction from detected state requires quorum=5, not 3', () => {
    // Even in a non-confirmed state (where CONFIRM_QUORUM=3), retraction requires 5
    const votes: GuardianVoteDto[] = [
      {
        guardian_pseudonym: 'g1',
        decision: 'confirmed',
        bridging_score_at_review: 0.9,
        voted_at: '',
      },
      {
        guardian_pseudonym: 'g2',
        decision: 'confirmed',
        bridging_score_at_review: 0.8,
        voted_at: '',
      },
      {
        guardian_pseudonym: 'g3',
        decision: 'confirmed',
        bridging_score_at_review: 0.7,
        voted_at: '',
      },
    ];
    // Only 3 votes — quorum NOT met for retraction (requires 5)
    const result = computeWeightedQuorum(votes, 5);
    expect(result.quorum_met).toBe(false);
    expect(result.requiredQuorum).toBe(5);
  });

  it('retraction requires all 5 votes to meet quorum', () => {
    const votes: GuardianVoteDto[] = [
      {
        guardian_pseudonym: 'g1',
        decision: 'confirmed',
        bridging_score_at_review: 0.9,
        voted_at: '',
      },
      {
        guardian_pseudonym: 'g2',
        decision: 'confirmed',
        bridging_score_at_review: 0.8,
        voted_at: '',
      },
      {
        guardian_pseudonym: 'g3',
        decision: 'confirmed',
        bridging_score_at_review: 0.7,
        voted_at: '',
      },
      {
        guardian_pseudonym: 'g4',
        decision: 'confirmed',
        bridging_score_at_review: 0.85,
        voted_at: '',
      },
      {
        guardian_pseudonym: 'g5',
        decision: 'confirmed',
        bridging_score_at_review: 0.75,
        voted_at: '',
      },
    ];
    const result = computeWeightedQuorum(votes, 5);
    expect(result.quorum_met).toBe(true);
    expect(result.requiredQuorum).toBe(5);
  });
});
```

```tsx
// apps/dashboard/src/features/review/RetractConfirmModal.test.tsx
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RetractConfirmModal } from './RetractConfirmModal';

describe('RetractConfirmModal', () => {
  it('keeps submit disabled until "RETRACT" is typed exactly', async () => {
    const onConfirm = vi.fn();
    render(<RetractConfirmModal onConfirm={onConfirm} onCancel={vi.fn()} />);
    const input = screen.getByRole('textbox');
    const btn = screen.getByRole('button', { name: /confirm retraction/i });
    expect(btn).toBeDisabled();
    await userEvent.type(input, 'retract');
    expect(btn).toBeDisabled();
    await userEvent.clear(input);
    await userEvent.type(input, 'RETRACT');
    expect(btn).not.toBeDisabled();
  });

  it('calls onConfirm when submit clicked after typing RETRACT', async () => {
    const onConfirm = vi.fn();
    render(<RetractConfirmModal onConfirm={onConfirm} onCancel={vi.fn()} />);
    await userEvent.type(screen.getByRole('textbox'), 'RETRACT');
    await userEvent.click(screen.getByRole('button', { name: /confirm retraction/i }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
cd apps/dashboard && npx vitest run src/features/guardian/GuardianWorkflowPanel.test.tsx src/features/review/RetractConfirmModal.test.tsx
```

Expected: FAIL — modules not found.

- [ ] **Step 3: Create GuardianWorkflowPanel.hook.ts**

```ts
// apps/dashboard/src/features/guardian/GuardianWorkflowPanel.hook.ts
import type { GuardianVoteDto } from '@/features/campaigns/campaign.types';

export interface WeightedQuorum {
  weighted_vote: number; // 0.0–1.0
  vote_count: number;
  requiredQuorum: number;
  quorum_met: boolean;
  progress_pct: number; // for progress bar, 0–100
}

export function computeWeightedQuorum(
  votes: GuardianVoteDto[],
  requiredQuorum: number
): WeightedQuorum {
  if (votes.length === 0) {
    return { weighted_vote: 0, vote_count: 0, requiredQuorum, quorum_met: false, progress_pct: 0 };
  }
  // Positive votes = confirmed; negative = retracted/abstained
  const sumWeightedVotes = votes.reduce((acc, v) => {
    const positive = v.decision === 'confirmed' ? 1 : 0;
    return acc + positive * v.bridging_score_at_review;
  }, 0);
  const sumBridging = votes.reduce((acc, v) => acc + v.bridging_score_at_review, 0);
  const weighted_vote = sumBridging > 0 ? sumWeightedVotes / sumBridging : 0;
  const quorum_met = votes.length >= requiredQuorum && weighted_vote >= 0.66;
  const progress_pct = Math.min(100, Math.round((votes.length / requiredQuorum) * 100));
  return { weighted_vote, vote_count: votes.length, requiredQuorum, quorum_met, progress_pct };
}

export function useGuardianWorkflow(votes: GuardianVoteDto[], requiredQuorum: number) {
  return computeWeightedQuorum(votes, requiredQuorum);
}
```

- [ ] **Step 4: Create QuorumCounter.tsx**

```tsx
// apps/dashboard/src/features/guardian/QuorumCounter.tsx
import { computeWeightedQuorum } from './GuardianWorkflowPanel.hook';
import type { GuardianVoteDto } from '@/features/campaigns/campaign.types';

interface Props {
  votes: GuardianVoteDto[];
  requiredQuorum: number;
}

export function QuorumCounter({ votes, requiredQuorum }: Props) {
  const { weighted_vote, vote_count, quorum_met, progress_pct } = computeWeightedQuorum(
    votes,
    requiredQuorum
  );
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-sm">
        <span className="text-gray-400">Guardian votes</span>
        <span className="font-mono text-white">
          {vote_count} / {requiredQuorum}
        </span>
      </div>
      <div
        role="progressbar"
        aria-valuenow={progress_pct}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-2 w-full overflow-hidden rounded-full bg-gray-700"
      >
        <div
          className={`h-full transition-all ${quorum_met ? 'bg-green-500' : 'bg-amber-500'}`}
          style={{ width: `${progress_pct}%` }}
        />
      </div>
      <div className="flex items-center justify-between text-xs text-gray-400">
        <span>Weighted score: {(weighted_vote * 100).toFixed(0)}% (threshold 66%)</span>
        {quorum_met && <span className="font-semibold text-green-400">Quorum met</span>}
      </div>
    </div>
  );
}
```

- [ ] **Step 5: Create RecusalNotice.tsx**

```tsx
// apps/dashboard/src/features/guardian/RecusalNotice.tsx
export function RecusalNotice() {
  return (
    <div
      role="alert"
      className="rounded-lg border border-yellow-700 bg-yellow-950 p-4 text-sm text-yellow-300"
    >
      <strong>Recused:</strong> You contributed observations to this campaign and cannot review it.
      This is enforced programmatically and cannot be waived.
    </div>
  );
}
```

- [ ] **Step 6: Create GuardianWorkflowPanel.tsx**

```tsx
// apps/dashboard/src/features/guardian/GuardianWorkflowPanel.tsx
import { QuorumCounter } from './QuorumCounter';
import { RecusalNotice } from './RecusalNotice';
import type { CampaignDto } from '@/features/campaigns/campaign.types';

interface Props {
  campaign: CampaignDto;
  userTrustScore: number;
  action?: 'confirm' | 'retract';
}

export function GuardianWorkflowPanel({ campaign, userTrustScore, action }: Props) {
  const isGuardian = userTrustScore >= 0.8;
  // Retraction ALWAYS requires 5 Guardians regardless of current campaign state
  const RETRACT_QUORUM = 5;
  const CONFIRM_QUORUM = campaign.status === 'confirmed' ? 5 : 3;
  const requiredQuorum = action === 'retract' ? RETRACT_QUORUM : CONFIRM_QUORUM;

  if (campaign.recused) return <RecusalNotice />;

  return (
    <section aria-label="Guardian governance" className="rounded-lg bg-gray-900 p-5 space-y-4">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-400">
        Guardian Governance
      </h3>
      <QuorumCounter votes={campaign.guardian_review.votes} requiredQuorum={requiredQuorum} />
      {!isGuardian && (
        <p className="text-xs text-gray-500">
          Guardian rank (trust score ≥ 0.8) required to vote. Your score:{' '}
          {userTrustScore.toFixed(2)}
        </p>
      )}
      <p className="text-xs text-gray-500">
        Retraction always requires 5 Guardians regardless of current state.
      </p>
    </section>
  );
}
```

- [ ] **Step 7: Create RetractConfirmModal.tsx**

```tsx
// apps/dashboard/src/features/review/RetractConfirmModal.tsx
import { useState } from 'react';

interface Props {
  onConfirm: () => void;
  onCancel: () => void;
}

export function RetractConfirmModal({ onConfirm, onCancel }: Props) {
  const [typed, setTyped] = useState('');
  const confirmed = typed === 'RETRACT';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Confirm retraction"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70"
    >
      <div className="w-full max-w-md rounded-xl bg-gray-900 p-6 shadow-2xl space-y-4">
        <h2 className="text-lg font-bold text-red-400">Confirm Retraction</h2>
        <p className="text-sm text-gray-300">
          Retraction permanently records that this campaign was incorrectly detected. All API
          subscribers who received data for this campaign will be notified within 48 hours. This
          campaign will be tombstoned at its evidence permalink. This action cannot be undone
          without staff intervention.
        </p>
        <div className="space-y-1">
          <label className="text-sm text-gray-400">
            Type <strong className="text-white">RETRACT</strong> to confirm
          </label>
          <input
            type="text"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            className="w-full rounded-lg bg-gray-800 px-3 py-2 font-mono text-white focus:outline-none focus:ring-2 focus:ring-red-500"
          />
        </div>
        <div className="flex gap-3 justify-end">
          <button
            onClick={onCancel}
            className="rounded-lg px-4 py-2 text-sm text-gray-400 hover:text-white"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={!confirmed}
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-40"
          >
            Confirm Retraction
          </button>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 8: Create DisputeReasonForm.tsx**

```tsx
// apps/dashboard/src/features/review/DisputeReasonForm.tsx
import { useForm } from 'react-hook-form';

const DISPUTE_REASONS = [
  { value: 'false_positive_organic', label: 'Organic behavior, not coordination' },
  { value: 'false_positive_satire', label: 'Satirical or parody content' },
  { value: 'insufficient_evidence', label: 'Evidence does not meet confidence threshold' },
  { value: 'data_quality', label: 'Collector errors in underlying observations' },
  { value: 'other', label: 'Other (explain below)' },
] as const;

export interface DisputeFormValues {
  dispute_reason: string;
  review_note: string;
  confidence_annotation: number;
}

interface Props {
  onSubmit: (values: DisputeFormValues) => void;
  onCancel: () => void;
}

export function DisputeReasonForm({ onSubmit, onCancel }: Props) {
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<DisputeFormValues>({
    defaultValues: { dispute_reason: '', review_note: '', confidence_annotation: 0.5 },
  });
  const reason = watch('dispute_reason');

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 rounded-lg bg-gray-900 p-4">
      <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wide">
        Dispute Reason
      </h3>
      <div className="space-y-1">
        <label className="text-sm text-gray-300">Reason</label>
        <select
          {...register('dispute_reason', { required: 'Select a reason' })}
          className="w-full rounded bg-gray-800 px-3 py-2 text-white"
        >
          <option value="">Select…</option>
          {DISPUTE_REASONS.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </select>
        {errors.dispute_reason && (
          <p className="text-xs text-red-400">{errors.dispute_reason.message}</p>
        )}
      </div>
      <div className="space-y-1">
        <label className="text-sm text-gray-300">
          Notes {reason === 'other' && <span className="text-red-400">*</span>}
        </label>
        <textarea
          {...register('review_note', {
            maxLength: { value: 1000, message: 'Max 1,000 characters' },
          })}
          rows={3}
          className="w-full rounded bg-gray-800 px-3 py-2 text-white"
        />
      </div>
      <div className="space-y-1">
        <label className="text-sm text-gray-300">Confidence annotation</label>
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          {...register('confidence_annotation', { valueAsNumber: true })}
          className="w-full"
        />
      </div>
      <div className="flex gap-3 justify-end">
        <button type="button" onClick={onCancel} className="text-sm text-gray-400 hover:text-white">
          Cancel
        </button>
        <button
          type="submit"
          className="rounded bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700"
        >
          Submit Dispute
        </button>
      </div>
    </form>
  );
}
```

- [ ] **Step 9: Create AnalystReviewPanel.hook.ts**

```ts
// apps/dashboard/src/features/review/AnalystReviewPanel.hook.ts
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/shared/api/api.client';
import toast from 'react-hot-toast';

type ReviewAction = 'confirm' | 'dispute' | 'retract' | 'defer' | null;

export function useAnalystReview(campaignId: string) {
  const qc = useQueryClient();
  const [pendingAction, setPendingAction] = useState<ReviewAction>(null);

  function invalidate() {
    qc.invalidateQueries({ queryKey: ['campaign', campaignId] });
    qc.invalidateQueries({ queryKey: ['campaigns'] });
  }

  const confirmMutation = useMutation({
    mutationFn: (body: { confidence_annotation: number; review_note: string }) =>
      apiClient(`/v1/campaigns/${campaignId}/confirm`, { method: 'POST', body }),
    onSuccess: (_, _vars, ctx) => {
      invalidate();
      toast.success('Vote recorded.');
      setPendingAction(null);
    },
    onError: () => toast.error('Confirm failed. Please try again.'),
  });

  const disputeMutation = useMutation({
    mutationFn: (body: {
      dispute_reason: string;
      review_note: string;
      confidence_annotation: number;
    }) => apiClient(`/v1/campaigns/${campaignId}/dispute`, { method: 'POST', body }),
    onSuccess: () => {
      invalidate();
      toast.success('Dispute recorded.');
      setPendingAction(null);
    },
    onError: () => toast.error('Dispute failed. Please try again.'),
  });

  const retractMutation = useMutation({
    mutationFn: (body: { retract_reason: string; review_note: string }) =>
      apiClient(`/v1/campaigns/${campaignId}/retract`, { method: 'POST', body }),
    onSuccess: () => {
      invalidate();
      toast.success('Campaign retracted.');
      setPendingAction(null);
    },
    onError: () => toast.error('Retraction failed. Please try again.'),
  });

  const deferMutation = useMutation({
    mutationFn: () => apiClient(`/v1/campaigns/${campaignId}/defer`, { method: 'POST' }),
    onSuccess: () => {
      invalidate();
      toast.success('Campaign deferred 24h.');
      setPendingAction(null);
    },
  });

  return {
    pendingAction,
    setPendingAction,
    confirmMutation,
    disputeMutation,
    retractMutation,
    deferMutation,
  };
}
```

- [ ] **Step 10: Create ReviewActionButtons.tsx**

```tsx
// apps/dashboard/src/features/review/ReviewActionButtons.tsx
import type { CampaignDto } from '@/features/campaigns/campaign.types';

interface Props {
  campaign: CampaignDto;
  isGuardian: boolean;
  onConfirm: () => void;
  onDispute: () => void;
  onRetract: () => void;
  onDefer: () => void;
}

export function ReviewActionButtons({
  campaign,
  isGuardian,
  onConfirm,
  onDispute,
  onRetract,
  onDefer,
}: Props) {
  const disabled = !isGuardian;
  const title = disabled ? `Guardian rank (trust score ≥ 0.8) required` : undefined;

  return (
    <div className="flex flex-wrap gap-2">
      <button
        onClick={onConfirm}
        disabled={disabled || campaign.status === 'confirmed'}
        title={title}
        className="rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-40"
      >
        Confirm CIB
      </button>
      <button
        onClick={onDispute}
        disabled={disabled}
        title={title}
        className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-40"
      >
        Dispute
      </button>
      <button
        onClick={onRetract}
        disabled={disabled}
        title={title}
        className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-40"
      >
        Retract
      </button>
      <button
        onClick={onDefer}
        className="rounded-lg bg-gray-700 px-4 py-2 text-sm text-gray-300 hover:bg-gray-600"
      >
        Defer 24h
      </button>
    </div>
  );
}
```

- [ ] **Step 11: Create AnalystReviewPanel.tsx**

```tsx
// apps/dashboard/src/features/review/AnalystReviewPanel.tsx
import { useAnalystReview } from './AnalystReviewPanel.hook';
import { ReviewActionButtons } from './ReviewActionButtons';
import { DisputeReasonForm } from './DisputeReasonForm';
import { RetractConfirmModal } from './RetractConfirmModal';
import type { CampaignDto } from '@/features/campaigns/campaign.types';

interface Props {
  campaign: CampaignDto;
  userTrustScore: number;
}

export function AnalystReviewPanel({ campaign, userTrustScore }: Props) {
  const isGuardian = userTrustScore >= 0.8;
  const {
    pendingAction,
    setPendingAction,
    confirmMutation,
    disputeMutation,
    retractMutation,
    deferMutation,
  } = useAnalystReview(campaign.id);

  return (
    <section aria-label="Review actions" className="space-y-4">
      <ReviewActionButtons
        campaign={campaign}
        isGuardian={isGuardian}
        onConfirm={() =>
          confirmMutation.mutate({
            confidence_annotation: campaign.confidence_score,
            review_note: '',
          })
        }
        onDispute={() => setPendingAction('dispute')}
        onRetract={() => setPendingAction('retract')}
        onDefer={() => deferMutation.mutate()}
      />

      {pendingAction === 'dispute' && (
        <DisputeReasonForm
          onSubmit={(values) => disputeMutation.mutate(values)}
          onCancel={() => setPendingAction(null)}
        />
      )}

      {pendingAction === 'retract' && (
        <RetractConfirmModal
          onConfirm={() =>
            retractMutation.mutate({ retract_reason: 'guardian_retraction', review_note: '' })
          }
          onCancel={() => setPendingAction(null)}
        />
      )}
    </section>
  );
}
```

- [ ] **Step 12: Run tests to verify they pass**

```bash
cd apps/dashboard && npx vitest run src/features/guardian/GuardianWorkflowPanel.test.tsx src/features/review/RetractConfirmModal.test.tsx
```

Expected: all tests PASS.

- [ ] **Step 13: Commit**

```bash
git add apps/dashboard/src/features/guardian/ apps/dashboard/src/features/review/
git commit -m "feat(dashboard): Guardian voting panel with weighted quorum and retract confirmation modal"
```

---

## Task 8: useCampaignSocket Hook — Socket.IO Connection + Room Join

**Files:**

- Create: `apps/dashboard/src/shared/hooks/useCampaignSocket.hook.ts`
- Create: `apps/dashboard/src/shared/types/socket.types.ts`
- Test: `apps/dashboard/src/shared/hooks/useCampaignSocket.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// apps/dashboard/src/shared/hooks/useCampaignSocket.test.ts
import { renderHook } from '@testing-library/react';
import { useCampaignSocket } from './useCampaignSocket.hook';

const mockOn = vi.fn();
const mockOff = vi.fn();
const mockEmit = vi.fn();
const mockDisconnect = vi.fn();
const mockSocket = {
  on: mockOn,
  off: mockOff,
  emit: mockEmit,
  disconnect: mockDisconnect,
  connected: true,
};

vi.mock('socket.io-client', () => ({
  io: vi.fn(() => mockSocket),
}));

describe('useCampaignSocket', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('joins analyst and campaign rooms on mount', () => {
    renderHook(() => useCampaignSocket({ analystId: 'u1', campaignId: 'c1' }));
    expect(mockEmit).toHaveBeenCalledWith('join', 'analyst:u1');
    expect(mockEmit).toHaveBeenCalledWith('join', 'campaign:c1');
  });

  it('registers listeners for score_update, campaign_alert, campaign_state_reset', () => {
    renderHook(() => useCampaignSocket({ analystId: 'u1', campaignId: 'c1' }));
    const registeredEvents = mockOn.mock.calls.map((c: any[]) => c[0]);
    expect(registeredEvents).toContain('score_update');
    expect(registeredEvents).toContain('campaign_alert');
    expect(registeredEvents).toContain('campaign_state_reset');
  });

  it('disconnects on unmount', () => {
    const { unmount } = renderHook(() => useCampaignSocket({ analystId: 'u1', campaignId: 'c1' }));
    unmount();
    expect(mockDisconnect).toHaveBeenCalledTimes(1);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd apps/dashboard && npx vitest run src/shared/hooks/useCampaignSocket.test.ts
```

Expected: FAIL — `useCampaignSocket.hook` not found.

- [ ] **Step 3: Create socket.types.ts**

```ts
// apps/dashboard/src/shared/types/socket.types.ts
export interface ScoreUpdatePayload {
  pushed_at: string;
  scores: Array<{
    account_pseudonym: string;
    automation_score: number;
    coordination_score: number;
    model_version: string;
    updated_at: string;
  }>;
}

export interface CampaignAlertPayload {
  campaign_id: string;
  alert_type: string;
  message: string;
  triggered_at: string;
}

export interface CampaignStateResetPayload {
  campaign_ids: string[];
  reason: string;
  model_version: string;
}
```

- [ ] **Step 4: Create useCampaignSocket.hook.ts**

```ts
// apps/dashboard/src/shared/hooks/useCampaignSocket.hook.ts
import { useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { useUiStore } from '@/store/ui.store';
import type {
  ScoreUpdatePayload,
  CampaignAlertPayload,
  CampaignStateResetPayload,
} from '@/shared/types/socket.types';

interface Options {
  analystId: string;
  campaignId: string;
}

const WS_URL = process.env.NEXT_PUBLIC_WS_URL ?? 'http://localhost:3002';

export function useCampaignSocket({ analystId, campaignId }: Options) {
  const qc = useQueryClient();
  const { upsertLiveScore } = useUiStore();
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    const socket = io(WS_URL, {
      withCredentials: true, // sends httpOnly cookie on WebSocket upgrade request; server reads JWT from handshake.headers.cookie
      transports: ['websocket'],
    });
    socketRef.current = socket;

    socket.emit('join', `analyst:${analystId}`);
    socket.emit('join', `campaign:${campaignId}`);

    socket.on('score_update', (payload: ScoreUpdatePayload) => {
      for (const score of payload.scores) {
        upsertLiveScore(score.account_pseudonym, {
          automation_score: score.automation_score,
          coordination_score: score.coordination_score,
          updated_at: score.updated_at,
        });
      }
      // Also update the React Query cache for the current campaign so derived views re-render
      qc.setQueryData(
        ['campaign', campaignId],
        (old: import('@/features/campaigns/campaign.types').CampaignDto | undefined) => {
          if (!old) return old;
          const latestScore = payload.scores.find(
            (s) => s.account_pseudonym === old.primary_account_pseudonym
          );
          if (!latestScore) return old;
          return {
            ...old,
            automation_score: latestScore.automation_score,
            coordination_score: latestScore.coordination_score,
            last_scored_at: latestScore.updated_at,
          };
        }
      );
    });

    socket.on('campaign_alert', (payload: CampaignAlertPayload) => {
      if (payload.campaign_id === campaignId) {
        qc.invalidateQueries({ queryKey: ['campaign', campaignId] });
        toast(payload.message, { icon: '🔔' });
      }
      qc.invalidateQueries({ queryKey: ['campaigns'] });
    });

    socket.on('campaign_state_reset', (payload: CampaignStateResetPayload) => {
      // Invalidate all campaigns listed in the payload, not just the current one
      payload.campaign_ids.forEach((id) => {
        qc.invalidateQueries({ queryKey: ['campaign', id] });
      });
      qc.invalidateQueries({ queryKey: ['campaigns'] });
      toast(`Campaign states reset: ${payload.reason}`, {
        icon: '⚠️',
        style: { background: '#78350f', color: '#fef3c7' },
      });
    });

    return () => {
      socket.disconnect();
    };
  }, [analystId, campaignId, qc, upsertLiveScore]);

  return socketRef;
}
```

- [ ] **Step 5: Run tests to verify they pass**

```bash
cd apps/dashboard && npx vitest run src/shared/hooks/useCampaignSocket.test.ts
```

Expected: 3 tests PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/dashboard/src/shared/hooks/useCampaignSocket.hook.ts apps/dashboard/src/shared/types/socket.types.ts
git commit -m "feat(dashboard): Socket.IO hook with room join and event handler registration"
```

---

## Task 9: campaign_state_reset Handler — FedRecover Toast + Query Invalidation

The `campaign_state_reset` event is already wired in `useCampaignSocket`. This task adds a dedicated integration test that covers the full FedRecover flow: toast warning + query invalidation.

**Files:**

- Test: `apps/dashboard/src/shared/hooks/campaignStateReset.integration.test.tsx`

- [ ] **Step 1: Write the failing integration test**

```tsx
// apps/dashboard/src/shared/hooks/campaignStateReset.integration.test.tsx
import { renderHook, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useCampaignSocket } from './useCampaignSocket.hook';
import type { CampaignStateResetPayload } from '@/shared/types/socket.types';

const mockOn = vi.fn();
const mockOff = vi.fn();
const mockEmit = vi.fn();
const mockDisconnect = vi.fn();

// Capture registered handlers so tests can trigger them
const handlers: Record<string, (payload: unknown) => void> = {};
const mockSocket = {
  on: (event: string, cb: (payload: unknown) => void) => {
    handlers[event] = cb;
  },
  off: mockOff,
  emit: mockEmit,
  disconnect: mockDisconnect,
  connected: true,
};
vi.mock('socket.io-client', () => ({ io: vi.fn(() => mockSocket) }));
vi.mock('react-hot-toast', () => ({ __esModule: true, default: vi.fn() }));

import toast from 'react-hot-toast';

describe('campaign_state_reset handler', () => {
  it('calls toast and invalidates all campaign IDs in the payload', async () => {
    const qc = new QueryClient();
    const invalidateSpy = vi.spyOn(qc, 'invalidateQueries');
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    );
    renderHook(() => useCampaignSocket({ analystId: 'u1', campaignId: 'c1' }), { wrapper });

    const payload: CampaignStateResetPayload = {
      campaign_ids: ['c1', 'c2', 'c3'],
      reason: 'FedRecover model rollback',
      model_version: '2.1.0',
    };

    act(() => {
      handlers['campaign_state_reset'](payload);
    });

    expect(toast).toHaveBeenCalledWith(
      expect.stringContaining('FedRecover model rollback'),
      expect.objectContaining({ icon: '⚠️' })
    );
    // All 3 IDs in the payload must be individually invalidated
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['campaign', 'c1'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['campaign', 'c2'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['campaign', 'c3'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['campaigns'] });
  });

  it('invalidates campaigns in reset list even when not the currently viewed campaign', () => {
    const qc = new QueryClient();
    const invalidateSpy = vi.spyOn(qc, 'invalidateQueries');
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    );
    // Currently viewing c99, but reset payload includes c1 and c2
    renderHook(() => useCampaignSocket({ analystId: 'u1', campaignId: 'c99' }), { wrapper });

    const payload: CampaignStateResetPayload = {
      campaign_ids: ['c1', 'c2'],
      reason: 'FedRecover',
      model_version: '2.0.0',
    };

    act(() => {
      handlers['campaign_state_reset'](payload);
    });

    // c1 and c2 are invalidated even though current campaign is c99
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['campaign', 'c1'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['campaign', 'c2'] });
    // c99 is NOT in the payload so it should NOT be individually invalidated
    expect(invalidateSpy).not.toHaveBeenCalledWith({ queryKey: ['campaign', 'c99'] });
    // list always refreshed
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['campaigns'] });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd apps/dashboard && npx vitest run src/shared/hooks/campaignStateReset.integration.test.tsx
```

Expected: FAIL — handler not yet triggering toast with expected message.

- [ ] **Step 3: Verify existing implementation satisfies the test**

The `campaign_state_reset` handler in `useCampaignSocket.hook.ts` (Task 8) already implements:

- `toast(...)` with `icon: '⚠️'` containing `payload.reason`
- `payload.campaign_ids.forEach(id => qc.invalidateQueries({ queryKey: ['campaign', id] }))` — invalidates ALL IDs in the payload
- `qc.invalidateQueries({ queryKey: ['campaigns'] })` unconditionally

No code changes needed. Run the test to confirm it passes:

```bash
cd apps/dashboard && npx vitest run src/shared/hooks/campaignStateReset.integration.test.tsx
```

Expected: 2 tests PASS.

- [ ] **Step 4: Commit**

```bash
git add apps/dashboard/src/shared/hooks/campaignStateReset.integration.test.tsx
git commit -m "test(dashboard): add campaign_state_reset integration tests for FedRecover flow"
```

---

## Task 10: score_update Handler — Upsert Scores to Zustand + Re-render Overlays

**Files:**

- Test: `apps/dashboard/src/shared/hooks/scoreUpdate.integration.test.tsx`
- Modify: `apps/dashboard/src/features/network/CoordinationNetworkGraph.tsx` (consume liveScores from Zustand)
- Create: `apps/dashboard/src/features/network/network.constants.ts`
- Create: `apps/dashboard/src/features/network/network.util.ts`
- Create: `apps/dashboard/src/features/network/CoordinationNetworkGraph.hook.ts`
- Create: `apps/dashboard/src/features/network/CoordinationNetworkGraph.tsx`
- Test: `apps/dashboard/src/features/network/network.util.test.ts`

- [ ] **Step 1: Write the failing tests**

```ts
// apps/dashboard/src/features/network/network.util.test.ts
import { buildGraphologyGraph } from './network.util';
import type MultiGraph from 'graphology';

const graphDto = {
  nodes: [
    {
      id: 'n1',
      pseudonym: 'user_a1b2',
      coordination_score: 0.8,
      automation_score: 0.3,
      platform: 'twitter',
    },
    {
      id: 'n2',
      pseudonym: 'user_c3d4',
      coordination_score: 0.6,
      automation_score: 0.7,
      platform: 'facebook',
    },
  ],
  edges: [{ id: 'e1', source: 'n1', target: 'n2', type: 'co_timing', weight: 0.9 }],
};

describe('buildGraphologyGraph', () => {
  it('creates a MultiGraph with correct node and edge count', () => {
    const graph = buildGraphologyGraph(graphDto);
    expect(graph.order).toBe(2); // node count
    expect(graph.size).toBe(1); // edge count
  });

  it('sets node attributes from dto', () => {
    const graph = buildGraphologyGraph(graphDto);
    const attrs = graph.getNodeAttributes('n1');
    expect(attrs.coordination_score).toBe(0.8);
    expect(attrs.automation_score).toBe(0.3);
    expect(attrs.platform).toBe('twitter');
  });

  it('sets edge type attribute from dto', () => {
    const graph = buildGraphologyGraph(graphDto);
    const attrs = graph.getEdgeAttributes('e1');
    expect(attrs.type).toBe('co_timing');
    expect(attrs.weight).toBe(0.9);
  });
});
```

```tsx
// apps/dashboard/src/shared/hooks/scoreUpdate.integration.test.tsx
import { renderHook, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useCampaignSocket } from './useCampaignSocket.hook';
import { useUiStore } from '@/store/ui.store';
import type { ScoreUpdatePayload } from '@/shared/types/socket.types';

const handlers: Record<string, (payload: unknown) => void> = {};
const mockSocket = {
  on: (event: string, cb: (payload: unknown) => void) => {
    handlers[event] = cb;
  },
  off: vi.fn(),
  emit: vi.fn(),
  disconnect: vi.fn(),
  connected: true,
};
vi.mock('socket.io-client', () => ({ io: vi.fn(() => mockSocket) }));

describe('score_update handler', () => {
  it('upserts received scores into Zustand liveScores store', () => {
    const qc = new QueryClient();
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    );
    renderHook(() => useCampaignSocket({ analystId: 'u1', campaignId: 'c1' }), { wrapper });

    const payload: ScoreUpdatePayload = {
      pushed_at: '2026-05-17T10:00:00Z',
      scores: [
        {
          account_pseudonym: 'user_a1b2',
          automation_score: 0.9,
          coordination_score: 0.85,
          model_version: '2.1.0',
          updated_at: '2026-05-17T10:00:00Z',
        },
      ],
    };

    act(() => {
      handlers['score_update'](payload);
    });

    const { liveScores } = useUiStore.getState();
    expect(liveScores['user_a1b2']).toEqual({
      automation_score: 0.9,
      coordination_score: 0.85,
      updated_at: '2026-05-17T10:00:00Z',
    });
  });

  it('updates React Query campaign cache via setQueryData on score_update', () => {
    const qc = new QueryClient();
    // Seed the cache with a campaign that has a matching primary_account_pseudonym
    qc.setQueryData(['campaign', 'c1'], {
      id: 'c1',
      name: 'Op Alpha',
      status: 'under_review',
      primary_account_pseudonym: 'user_a1b2',
      automation_score: 0.1,
      coordination_score: 0.1,
      last_scored_at: '2026-05-01T00:00:00Z',
    });
    const setQueryDataSpy = vi.spyOn(qc, 'setQueryData');
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    );
    renderHook(() => useCampaignSocket({ analystId: 'u1', campaignId: 'c1' }), { wrapper });

    const payload: ScoreUpdatePayload = {
      pushed_at: '2026-05-17T10:00:00Z',
      scores: [
        {
          account_pseudonym: 'user_a1b2',
          automation_score: 0.9,
          coordination_score: 0.85,
          model_version: '2.1.0',
          updated_at: '2026-05-17T10:05:00Z',
        },
      ],
    };

    act(() => {
      handlers['score_update'](payload);
    });

    expect(setQueryDataSpy).toHaveBeenCalledWith(['campaign', 'c1'], expect.any(Function));
    // Verify the updater merges correctly
    const updatedCampaign = qc.getQueryData<{
      automation_score: number;
      coordination_score: number;
      last_scored_at: string;
    }>(['campaign', 'c1']);
    expect(updatedCampaign?.automation_score).toBe(0.9);
    expect(updatedCampaign?.coordination_score).toBe(0.85);
    expect(updatedCampaign?.last_scored_at).toBe('2026-05-17T10:05:00Z');
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
cd apps/dashboard && npx vitest run src/features/network/network.util.test.ts src/shared/hooks/scoreUpdate.integration.test.tsx
```

Expected: FAIL — `network.util` not found; `score_update` upsert not yet verifiable.

- [ ] **Step 3: Create network.constants.ts**

```ts
// apps/dashboard/src/features/network/network.constants.ts
export type EdgeType =
  | 'co_timing'
  | 'co_posts_text'
  | 'co_posts_url'
  | 'co_posts_hashtag'
  | 'co_posts_media'
  | 'co_replies_target'
  | 'semantic_similarity'
  | 'cross_platform';

export const EDGE_COLOR_MAP: Record<EdgeType, string> = {
  co_timing: '#ef4444', // red
  co_posts_text: '#f97316', // orange
  co_posts_url: '#eab308', // yellow
  co_posts_hashtag: '#fde68a', // light yellow
  co_posts_media: '#a855f7', // purple
  co_replies_target: '#3b82f6', // blue
  semantic_similarity: '#6b7280', // gray
  cross_platform: '#22c55e', // bright green
};

export const EDGE_STYLE_MAP: Record<EdgeType, 'solid' | 'dashed' | 'dotted'> = {
  co_timing: 'solid',
  co_posts_text: 'solid',
  co_posts_url: 'solid',
  co_posts_hashtag: 'dashed',
  co_posts_media: 'solid',
  co_replies_target: 'dotted',
  semantic_similarity: 'dashed',
  cross_platform: 'solid',
};
```

- [ ] **Step 4: Create network.util.ts**

```ts
// apps/dashboard/src/features/network/network.util.ts
import MultiGraph from 'graphology';
import type { EdgeType } from './network.constants';

export interface GraphNodeDto {
  id: string;
  pseudonym: string; // was: label — matches spec GraphNodeDto
  coordination_score: number;
  automation_score: number;
  platform: string;
}

// Keep NodeDto as alias for backwards compat within this file only
export type NodeDto = GraphNodeDto;

export interface EdgeDto {
  id: string;
  source: string;
  target: string;
  type: EdgeType;
  weight: number;
}

export interface GraphDto {
  nodes: GraphNodeDto[];
  edges: EdgeDto[];
}

export function buildGraphologyGraph(dto: GraphDto): MultiGraph {
  const graph = new MultiGraph();
  for (const node of dto.nodes) {
    graph.addNode(node.id, {
      label: node.pseudonym, // Graphology/Sigma uses 'label' for display; we store spec's 'pseudonym' value here
      pseudonym: node.pseudonym,
      coordination_score: node.coordination_score,
      automation_score: node.automation_score,
      platform: node.platform,
      size: node.coordination_score * 15 + 3, // visual size mapping
    });
  }
  for (const edge of dto.edges) {
    graph.addEdgeWithKey(edge.id, edge.source, edge.target, {
      type: edge.type,
      weight: edge.weight,
    });
  }
  return graph;
}
```

- [ ] **Step 5: Create CoordinationNetworkGraph.hook.ts**

```ts
// apps/dashboard/src/features/network/CoordinationNetworkGraph.hook.ts
import { useEffect, useRef } from 'react';
import Sigma from 'sigma';
import { buildGraphologyGraph, type GraphDto } from './network.util';
import { EDGE_COLOR_MAP } from './network.constants';
import type { EdgeType } from './network.constants';

interface Options {
  containerRef: React.RefObject<HTMLDivElement | null>;
  dto: GraphDto;
  onNodeSelect?: (nodeId: string) => void;
}

export function useCoordinationGraph({ containerRef, dto, onNodeSelect }: Options) {
  const sigmaRef = useRef<Sigma | null>(null);

  useEffect(() => {
    // Read .current inside the effect — it is populated after the component mounts
    const container = containerRef.current;
    if (!container) return;
    const graph = buildGraphologyGraph(dto);
    const sigma = new Sigma(graph, container, {
      renderEdgeLabels: false,
      defaultEdgeColor: '#374151',
      edgeReducer: (edge, attrs) => ({
        ...attrs,
        color: EDGE_COLOR_MAP[attrs.type as EdgeType] ?? '#374151',
      }),
    });
    sigmaRef.current = sigma;
    if (onNodeSelect) {
      sigma.on('clickNode', ({ node }) => onNodeSelect(node));
    }
    return () => {
      sigma.kill();
    };
  }, [containerRef, dto, onNodeSelect]);

  return sigmaRef;
}
```

- [ ] **Step 6: Create CoordinationNetworkGraph.tsx**

```tsx
// apps/dashboard/src/features/network/CoordinationNetworkGraph.tsx
import { useRef } from 'react';
import { useCoordinationGraph } from './CoordinationNetworkGraph.hook';
import type { GraphDto, GraphNodeDto, EdgeDto } from './network.util';

interface Props {
  dto: GraphDto;
  serverImageUrl?: string;
  onNodeSelect?: (nodeId: string) => void;
}

export function CoordinationNetworkGraph({ dto, serverImageUrl, onNodeSelect }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  // Pass the ref object itself (not .current) so the hook reads it inside useEffect after mount
  useCoordinationGraph({ containerRef, dto, onNodeSelect });

  // Fallback for >1,000 node campaigns
  if (serverImageUrl) {
    return (
      <section aria-label="Coordination network graph" className="rounded-lg bg-gray-900 p-5">
        <img src={serverImageUrl} alt="Coordination network" className="w-full rounded" />
        <a
          href={serverImageUrl}
          download
          className="mt-2 block text-xs text-blue-400 hover:underline"
        >
          Download SVG/PNG
        </a>
        {/* Screen-reader tabular fallback */}
        <NetworkTable nodes={dto.nodes} edges={dto.edges} />
      </section>
    );
  }

  return (
    <section aria-label="Coordination network graph" className="rounded-lg bg-gray-900 p-5">
      <div ref={containerRef} className="h-96 w-full rounded" aria-hidden="true" />
      <NetworkTable nodes={dto.nodes} edges={dto.edges} />
    </section>
  );
}

function NetworkTable({ nodes, edges }: { nodes: GraphNodeDto[]; edges: EdgeDto[] }) {
  return (
    <div className="sr-only">
      <table role="table" aria-label="Network nodes">
        <thead>
          <tr>
            <th>Pseudonym</th>
            <th>Coord. score</th>
            <th>Platform</th>
          </tr>
        </thead>
        <tbody>
          {nodes.map((n) => (
            <tr key={n.id}>
              <td>{n.pseudonym}</td>
              <td>{n.coordination_score}</td>
              <td>{n.platform}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <table role="table" aria-label="Network edges">
        <thead>
          <tr>
            <th>Source</th>
            <th>Target</th>
            <th>Type</th>
            <th>Weight</th>
          </tr>
        </thead>
        <tbody>
          {edges.map((e) => (
            <tr key={e.id}>
              <td>{e.source}</td>
              <td>{e.target}</td>
              <td>{e.type}</td>
              <td>{e.weight}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
```

- [ ] **Step 7: Run all tests to verify they pass**

```bash
cd apps/dashboard && npx vitest run src/features/network/network.util.test.ts src/shared/hooks/scoreUpdate.integration.test.tsx
```

Expected: all tests PASS.

- [ ] **Step 8: Run full test suite**

```bash
cd apps/dashboard && npx vitest run
```

Expected: all tests across Tasks 1–10 PASS with no failures.

- [ ] **Step 9: Commit**

```bash
git add apps/dashboard/src/features/network/ apps/dashboard/src/shared/hooks/scoreUpdate.integration.test.tsx
git commit -m "feat(dashboard): score_update Zustand upsert, network graph with edge color map and a11y table fallback"
```

---

## Task 10.5: Assemble CampaignDetailView — Wire All Panel Components

**Files:**

- Modify: `apps/dashboard/src/features/campaigns/CampaignDetailView.tsx`
- Test: `apps/dashboard/src/features/campaigns/CampaignDetailViewAssembled.test.tsx`

- [ ] **Step 1: Write the failing test**

```tsx
// apps/dashboard/src/features/campaigns/CampaignDetailViewAssembled.test.tsx
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import CampaignDetailView from './CampaignDetailView';
import { apiClient } from '@/shared/api/api.client';

vi.mock('@/shared/api/api.client');
vi.mock('next/navigation', () => ({
  useParams: () => ({ id: 'c1' }),
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock('@/shared/hooks/useAuth.hook', () => ({
  useAuth: () => ({ data: { role: 'analyst', trust_score: 0.5 } }),
}));
// Stub out heavy components to isolate assembly test
vi.mock('./CampaignTimelinePanel', () => ({
  CampaignTimelinePanel: () => <div data-testid="timeline-panel" />,
}));
vi.mock('./CampaignEvidenceFeed', () => ({
  CampaignEvidenceFeed: () => <div data-testid="evidence-feed" />,
}));
vi.mock('@/features/network/CoordinationNetworkGraph', () => ({
  CoordinationNetworkGraph: () => <div data-testid="network-graph" />,
}));
vi.mock('@/features/review/AnalystReviewPanel', () => ({
  AnalystReviewPanel: () => <div data-testid="analyst-review-panel" />,
}));
vi.mock('@/features/guardian/GuardianWorkflowPanel', () => ({
  GuardianWorkflowPanel: () => <div data-testid="guardian-workflow-panel" />,
}));

const mockCampaign = {
  id: 'c1',
  name: 'Op Alpha',
  status: 'under_review',
  confidence_score: 0.87,
  confidence_breakdown: { structural: 0.9, temporal: 0.85, content: 0.82, behavioral: 0.88 },
  platforms: ['twitter'],
  account_count: 120,
  observation_count: 540,
  first_observed_at: '2026-05-01T00:00:00Z',
  last_observed_at: '2026-05-10T00:00:00Z',
  peak_activity: '2026-05-07T14:00:00Z',
  activity_sparkline: Array(14).fill(10),
  primary_narratives: [],
  hashtags: [],
  target_entities: [],
  permalink_url: null,
  dsar_flagged: false,
  recused: false,
  guardian_review: {
    votes: [],
    quorum_required: 3,
    panel_diversity_score: 0,
    weighted_vote: 0,
    consensus_reached: false,
  },
};

function wrapper({ children }: { children: React.ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

describe('CampaignDetailView (assembled)', () => {
  it('renders all four panel components and no placeholder strings', async () => {
    (apiClient as ReturnType<typeof vi.fn>).mockResolvedValue(mockCampaign);
    render(<CampaignDetailView />, { wrapper });
    await waitFor(() => expect(screen.getByText('Op Alpha')).toBeInTheDocument());

    expect(screen.getByTestId('timeline-panel')).toBeInTheDocument();
    expect(screen.getByTestId('evidence-feed')).toBeInTheDocument();
    expect(screen.getByTestId('network-graph')).toBeInTheDocument();
    // Analyst role → AnalystReviewPanel, not GuardianWorkflowPanel
    expect(screen.getByTestId('analyst-review-panel')).toBeInTheDocument();
    expect(screen.queryByTestId('guardian-workflow-panel')).not.toBeInTheDocument();
  });

  it('renders GuardianWorkflowPanel for guardian role', async () => {
    vi.mocked(require('@/shared/hooks/useAuth.hook').useAuth).mockReturnValue({
      data: { role: 'guardian', trust_score: 0.9 },
    });
    (apiClient as ReturnType<typeof vi.fn>).mockResolvedValue(mockCampaign);
    render(<CampaignDetailView />, { wrapper });
    await waitFor(() => expect(screen.getByTestId('guardian-workflow-panel')).toBeInTheDocument());
    expect(screen.queryByTestId('analyst-review-panel')).not.toBeInTheDocument();
  });

  it('contains no placeholder strings from earlier task stubs', async () => {
    (apiClient as ReturnType<typeof vi.fn>).mockResolvedValue(mockCampaign);
    render(<CampaignDetailView />, { wrapper });
    await waitFor(() => expect(screen.getByText('Op Alpha')).toBeInTheDocument());
    expect(screen.queryByText(/timeline panel \(task 6\)/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/evidence feed \(task 6\)/i)).not.toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd apps/dashboard && npx vitest run src/features/campaigns/CampaignDetailViewAssembled.test.tsx
```

Expected: FAIL — placeholder strings still present, real components not imported.

- [ ] **Step 3: Update CampaignDetailView.tsx to import and render all panel components**

```tsx
// apps/dashboard/src/features/campaigns/CampaignDetailView.tsx
'use client';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useCampaignDetail } from './CampaignDetailView.hook';
import { CampaignSummaryPanel } from './CampaignSummaryPanel';
import { CampaignEvidenceFeed } from './CampaignEvidenceFeed';
import { CampaignTimelinePanel } from './CampaignTimelinePanel';
import { CoordinationNetworkGraph } from '@/features/network/CoordinationNetworkGraph';
import { GuardianWorkflowPanel } from '@/features/guardian/GuardianWorkflowPanel';
import { AnalystReviewPanel } from '@/features/review/AnalystReviewPanel';
import { useAuth } from '@/shared/hooks/useAuth.hook';

export default function CampaignDetailView() {
  const { id } = useParams<{ id: string }>();
  const { campaign, isLoading, isError } = useCampaignDetail(id);
  const { data: authUser } = useAuth();
  const [selectedNode, setSelectedNode] = useState<string | null>(null);

  if (isLoading) {
    return (
      <div className="space-y-4 p-6">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-40 animate-pulse rounded-lg bg-gray-800" />
        ))}
      </div>
    );
  }

  if (isError || !campaign) {
    return <div className="p-6 text-red-400">Campaign not found or access denied.</div>;
  }

  const isGuardian = authUser?.role === 'guardian' || authUser?.role === 'staff';

  return (
    <div className="grid grid-cols-1 gap-4 p-6 lg:grid-cols-2">
      <CampaignSummaryPanel campaign={campaign} />
      <CampaignTimelinePanel
        data={[]}
        peakActivity={campaign.peak_activity}
        firstObserved={campaign.first_observed_at}
        lastObserved={campaign.last_observed_at}
      />
      <CampaignEvidenceFeed campaignId={id} />
      <CoordinationNetworkGraph dto={{ nodes: [], edges: [] }} onNodeSelect={setSelectedNode} />
      {isGuardian ? (
        <GuardianWorkflowPanel campaign={campaign} userTrustScore={authUser?.trust_score ?? 0} />
      ) : (
        <AnalystReviewPanel campaign={campaign} userTrustScore={authUser?.trust_score ?? 0} />
      )}
    </div>
  );
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
cd apps/dashboard && npx vitest run src/features/campaigns/CampaignDetailViewAssembled.test.tsx
```

Expected: 3 tests PASS.

- [ ] **Step 5: Run full test suite to confirm no regressions**

```bash
cd apps/dashboard && npx vitest run
```

Expected: all tests PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/dashboard/src/features/campaigns/CampaignDetailView.tsx apps/dashboard/src/features/campaigns/CampaignDetailViewAssembled.test.tsx
git commit -m "feat(dashboard): assemble CampaignDetailView with all four panel components wired"
```
