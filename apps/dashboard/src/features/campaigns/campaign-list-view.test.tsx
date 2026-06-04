import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import CampaignListView from './campaign-list-view';
import { apiClient } from '@/shared/api/api.client';
import { ToastProvider } from '@/shared/components/toast-provider';

vi.mock('@/shared/api/api.client');
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/shared/hooks/use-bookmarks.hook', () => ({
  useBookmarks: () => ({ bookmarks: [], toggleBookmark: vi.fn(), isBookmarked: () => false }),
}));
vi.mock('./campaign-list-filters', () => ({
  CampaignListFilters: () => <div data-testid="campaign-list-filters" />,
}));

const mockCampaigns = [
  {
    campaign_id: '1',
    name: 'Op Alpha',
    slug: 'op-alpha',
    status: 'detected',
    coordination_score: 0.87,
    platforms: ['twitter'],
    account_count: 120,
    observation_count: 540,
    edge_count: 200,
    coordination_types: ['co_timing'],
    first_activity_at: '2026-05-01T00:00:00Z',
    last_activity_at: '2026-05-10T00:00:00Z',
  },
  {
    campaign_id: '2',
    name: 'Op Beta',
    slug: 'op-beta',
    status: 'confirmed',
    coordination_score: 0.95,
    platforms: ['facebook'],
    account_count: 80,
    observation_count: 300,
    edge_count: 150,
    coordination_types: ['co_posts_text'],
    first_activity_at: '2026-04-20T00:00:00Z',
    last_activity_at: '2026-05-05T00:00:00Z',
  },
];

function wrapper({ children }: { children: React.ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={qc}>
      <ToastProvider>{children}</ToastProvider>
    </QueryClientProvider>
  );
}

describe('CampaignListView', () => {
  it('renders campaign rows after data loads', async () => {
    (apiClient as ReturnType<typeof vi.fn>).mockResolvedValue({ items: mockCampaigns });
    render(<CampaignListView />, { wrapper });
    await waitFor(() => expect(screen.getByText('Op Alpha')).toBeInTheDocument());
    expect(screen.getByText('Op Beta')).toBeInTheDocument();
  });

  it('calls apiClient with /v1/campaigns', async () => {
    (apiClient as ReturnType<typeof vi.fn>).mockResolvedValue({ items: [mockCampaigns[0]] });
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
