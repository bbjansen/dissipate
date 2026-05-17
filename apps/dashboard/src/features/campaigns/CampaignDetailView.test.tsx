import { render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import CampaignDetailView from './CampaignDetailView'
import { apiClient } from '@/shared/api/api.client'

vi.mock('@/shared/api/api.client')
vi.mock('next/navigation', () => ({
  useParams: () => ({ id: 'c1' }),
  useRouter: () => ({ push: vi.fn() }),
}))
vi.mock('@/shared/hooks/useAuth.hook', () => ({
  useAuth: () => ({ data: { role: 'analyst', trust_score: 0.5 } }),
}))
vi.mock('./CampaignTimelinePanel', () => ({
  CampaignTimelinePanel: () => <div data-testid="timeline-panel" />,
}))
vi.mock('./CampaignEvidenceFeed', () => ({
  CampaignEvidenceFeed: () => <div data-testid="evidence-feed" />,
}))
vi.mock('@/features/network/CoordinationNetworkGraph', () => ({
  CoordinationNetworkGraph: () => <div data-testid="network-graph" />,
}))
vi.mock('@/features/review/AnalystReviewPanel', () => ({
  AnalystReviewPanel: () => <div data-testid="analyst-review-panel" />,
}))
vi.mock('@/features/guardian/GuardianWorkflowPanel', () => ({
  GuardianWorkflowPanel: () => <div data-testid="guardian-workflow-panel" />,
}))

const mockCampaign = {
  id: 'c1', name: 'Op Alpha', status: 'detected', confidence_score: 0.87,
  confidence_breakdown: { structural: 0.9, temporal: 0.85, content: 0.82, behavioral: 0.88 },
  platforms: ['twitter'], account_count: 120, observation_count: 540,
  first_observed_at: '2026-05-01T00:00:00Z', last_observed_at: '2026-05-10T00:00:00Z',
  peak_activity: '2026-05-07T14:00:00Z', activity_sparkline: Array(14).fill(10),
  primary_narratives: ['Election fraud'], hashtags: ['#stealect'],
  target_entities: [], permalink_url: null, dsar_flagged: false,
  recused: false,
  guardian_review: { votes: [], quorum_required: 3, panel_diversity_score: 0, weighted_vote: 0, consensus_reached: false },
}

function makeWrapper() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return function wrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  }
}

describe('CampaignDetailView', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('calls GET /v1/campaigns/:id and renders campaign name', async () => {
    (apiClient as ReturnType<typeof vi.fn>).mockResolvedValue(mockCampaign)
    render(<CampaignDetailView />, { wrapper: makeWrapper() })
    await waitFor(() => expect(screen.getByText('Op Alpha')).toBeInTheDocument())
  })

  it('fires POST /campaigns/:id/open when status is detected', async () => {
    (apiClient as ReturnType<typeof vi.fn>).mockResolvedValue(mockCampaign)
    render(<CampaignDetailView />, { wrapper: makeWrapper() })
    await waitFor(() =>
      expect(apiClient).toHaveBeenCalledWith('/v1/campaigns/c1/open', { method: 'POST' })
    )
  })

  it('does NOT call /open when status is already under_review', async () => {
    const mockFn = vi.fn().mockResolvedValue({ ...mockCampaign, status: 'under_review' })
    vi.mocked(apiClient).mockImplementation(mockFn)
    render(<CampaignDetailView />, { wrapper: makeWrapper() })
    await waitFor(() => expect(screen.getByText('Op Alpha')).toBeInTheDocument())
    expect(mockFn).not.toHaveBeenCalledWith('/v1/campaigns/c1/open', expect.anything())
  })
})
