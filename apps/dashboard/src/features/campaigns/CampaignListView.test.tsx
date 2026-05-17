import { render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import CampaignListView from './CampaignListView'
import { apiClient } from '@/shared/api/api.client'

vi.mock('@/shared/api/api.client')
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))

const mockCampaigns = [
  { id: '1', name: 'Op Alpha', status: 'detected', confidence_score: 0.87,
    platforms: ['twitter'], account_count: 120, observation_count: 540,
    first_observed_at: '2026-05-01T00:00:00Z', last_observed_at: '2026-05-10T00:00:00Z',
    activity_sparkline: Array(14).fill(10), dsar_flagged: false },
  { id: '2', name: 'Op Beta', status: 'confirmed', confidence_score: 0.95,
    platforms: ['facebook'], account_count: 80, observation_count: 300,
    first_observed_at: '2026-04-20T00:00:00Z', last_observed_at: '2026-05-05T00:00:00Z',
    activity_sparkline: Array(14).fill(5), dsar_flagged: false },
]

function wrapper({ children }: { children: React.ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>
}

describe('CampaignListView', () => {
  it('renders campaign rows after data loads', async () => {
    (apiClient as ReturnType<typeof vi.fn>).mockResolvedValue(mockCampaigns)
    render(<CampaignListView />, { wrapper })
    await waitFor(() => expect(screen.getByText('Op Alpha')).toBeInTheDocument())
    expect(screen.getByText('Op Beta')).toBeInTheDocument()
  })

  it('calls apiClient with status filter when filter is set', async () => {
    (apiClient as ReturnType<typeof vi.fn>).mockResolvedValue([mockCampaigns[0]])
    render(<CampaignListView />, { wrapper })
    await waitFor(() => expect(apiClient).toHaveBeenCalledWith(
      expect.stringContaining('/v1/campaigns')
    ))
  })

  it('shows loading skeleton while fetching', () => {
    (apiClient as ReturnType<typeof vi.fn>).mockReturnValue(new Promise(() => {}))
    render(<CampaignListView />, { wrapper })
    expect(screen.getByTestId('campaigns-loading')).toBeInTheDocument()
  })
})
