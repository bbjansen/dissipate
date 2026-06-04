import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CampaignListRow } from './campaign-list-row';
import type { CampaignListItemDto } from './campaign.types';

const mockPush = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mockPush }) }));

const campaign: CampaignListItemDto = {
  campaign_id: 'c1',
  name: 'Op Alpha',
  slug: 'op-alpha',
  status: 'under_review',
  coordination_score: 0.76,
  platforms: ['twitter', 'facebook'],
  account_count: 120,
  observation_count: 540,
  edge_count: 42,
  first_activity_at: '2026-05-01T00:00:00Z',
  last_activity_at: '2026-05-10T00:00:00Z',
  coordination_types: ['co_tweet', 'co_retweet'],
};

describe('CampaignListRow', () => {
  it('renders campaign name and status badge', () => {
    render(<CampaignListRow campaign={campaign} />);
    expect(screen.getByText('Op Alpha')).toBeInTheDocument();
  });

  it('navigates to campaign detail on click', async () => {
    render(<CampaignListRow campaign={campaign} />);
    await userEvent.click(screen.getByRole('button', { name: /op alpha/i }));
    expect(mockPush).toHaveBeenCalledWith('/campaigns/c1');
  });
});
