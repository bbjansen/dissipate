import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { CampaignEvidenceFeed } from './CampaignEvidenceFeed'
import { apiClient } from '@/shared/api/api.client'

vi.mock('@/shared/api/api.client')

const mockObservations = [
  { id: 'o1', author_pseudonym: 'user_a1b2', platform: 'twitter',
    timestamp: '2026-05-07T14:23:00Z', text_excerpt: 'Coordinated message text',
    coordination_signals: ['co_timing', 'co_posts_text'], is_hypothetical: false },
  { id: 'o2', author_pseudonym: 'user_c3d4', platform: 'facebook',
    timestamp: '2026-05-07T14:24:00Z', text_excerpt: 'Similar phrasing found',
    coordination_signals: ['semantic_similarity'], is_hypothetical: true },
]

function wrapper({ children }: { children: React.ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>
}

describe('CampaignEvidenceFeed', () => {
  it('renders observation list', async () => {
    (apiClient as ReturnType<typeof vi.fn>).mockResolvedValue(mockObservations)
    render(<CampaignEvidenceFeed campaignId="c1" />, { wrapper })
    await waitFor(() => expect(screen.getByText('user_a1b2')).toBeInTheDocument())
    expect(screen.getByText('user_c3d4')).toBeInTheDocument()
  })

  it('shows [HYPOTHETICAL MATCH] badge on hypothetical observations', async () => {
    (apiClient as ReturnType<typeof vi.fn>).mockResolvedValue(mockObservations)
    render(<CampaignEvidenceFeed campaignId="c1" />, { wrapper })
    await waitFor(() =>
      expect(screen.getByText('[HYPOTHETICAL MATCH]')).toBeInTheDocument()
    )
  })

  it('calls POST /observations/:id/flag when flag button clicked', async () => {
    (apiClient as ReturnType<typeof vi.fn>).mockResolvedValue(mockObservations)
    const flagMock = vi.fn().mockResolvedValue({})
    ;(apiClient as ReturnType<typeof vi.fn>).mockImplementation((path: string) => {
      if (path.includes('/flag')) return flagMock()
      return Promise.resolve(mockObservations)
    })
    render(<CampaignEvidenceFeed campaignId="c1" />, { wrapper })
    await waitFor(() => screen.getAllByRole('button', { name: /flag/i }))
    await userEvent.click(screen.getAllByRole('button', { name: /flag/i })[0])
    expect(flagMock).toHaveBeenCalledTimes(1)
  })
})
