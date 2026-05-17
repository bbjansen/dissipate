import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CampaignListRow } from './CampaignListRow'

const mockPush = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mockPush }) }))

const campaign = {
  id: 'c1', name: 'Op Alpha', status: 'under_review' as const,
  confidence_score: 0.76, platforms: ['twitter','facebook'],
  account_count: 120, observation_count: 540,
  first_observed_at: '2026-05-01T00:00:00Z', last_observed_at: '2026-05-10T00:00:00Z',
  activity_sparkline: Array(14).fill(10), dsar_flagged: false,
}

describe('CampaignListRow', () => {
  it('renders campaign name, "Under Review" badge, and confidence bar', () => {
    render(<CampaignListRow campaign={campaign} />)
    expect(screen.getByText('Op Alpha')).toBeInTheDocument()
    expect(screen.getByText('Under Review')).toBeInTheDocument()
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '76')
  })

  it('navigates to campaign detail on click', async () => {
    render(<CampaignListRow campaign={campaign} />)
    await userEvent.click(screen.getByRole('button', { name: /op alpha/i }))
    expect(mockPush).toHaveBeenCalledWith('/campaigns/c1')
  })

  it('shows DSAR badge when dsar_flagged is true', () => {
    render(<CampaignListRow campaign={{ ...campaign, dsar_flagged: true }} />)
    expect(screen.getByText(/⚠️ DSAR/)).toBeInTheDocument()
  })
})
