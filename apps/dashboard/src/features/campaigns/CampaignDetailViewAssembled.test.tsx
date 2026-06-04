import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import CampaignDetailView from './CampaignDetailView';
import { apiClient } from '@/shared/api/api.client';
import * as authHook from '@/shared/hooks/useAuth.hook';
import { useAuthStore } from '@/shared/stores/auth.store';
import { ToastProvider } from '@/shared/components/ToastProvider';
import type { CampaignDto } from './campaign.types';

vi.mock('@/shared/api/api.client');
vi.mock('next/navigation', () => ({
  useParams: () => ({ id: 'c1' }),
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock('@/shared/hooks/useAuth.hook', () => ({
  useAuth: vi.fn(() => ({ data: { role: 'analyst', trust_score: 0.5 } })),
}));
vi.mock('@/shared/hooks/useBookmarks.hook', () => ({
  useBookmarks: () => ({ isBookmarked: () => false, toggleBookmark: vi.fn() }),
}));

vi.mock('./CampaignSummaryPanel', () => ({
  CampaignSummaryPanel: () => <div data-testid="summary-panel" />,
}));
vi.mock('./CampaignEvidenceFeed', () => ({
  CampaignEvidenceFeed: () => <div data-testid="evidence-feed" />,
}));
vi.mock('./CampaignTimelinePanel', () => ({
  CampaignTimelinePanel: () => <div data-testid="timeline-panel" />,
}));
vi.mock('./CampaignSignalsPanel', () => ({
  CampaignSignalsPanel: () => <div data-testid="signals-panel" />,
}));
vi.mock('./CampaignRelatedPanel', () => ({
  CampaignRelatedPanel: () => <div data-testid="related-panel" />,
}));
vi.mock('./CampaignAuditTrail', () => ({
  CampaignAuditTrail: () => <div data-testid="audit-trail" />,
}));
vi.mock('./CampaignEvolutionTimeline', () => ({
  CampaignEvolutionTimeline: () => <div data-testid="evolution-timeline" />,
}));
vi.mock('./BotScoreBreakdownPanel', () => ({
  BotScoreBreakdownPanel: () => <div data-testid="bot-score-panel" />,
}));
vi.mock('./CampaignNotesPanel', () => ({
  CampaignNotesPanel: () => <div data-testid="notes-panel" />,
}));
vi.mock('./CampaignReportExport', () => ({
  CampaignReportExport: () => <div data-testid="report-export" />,
}));
vi.mock('./ThreatAssessmentPanel', () => ({
  ThreatAssessmentPanel: () => <div data-testid="threat-panel" />,
}));
vi.mock('./TacticMappingPanel', () => ({
  TacticMappingPanel: () => <div data-testid="tactic-panel" />,
}));
vi.mock('./IOCPanel', () => ({ IOCPanel: () => <div data-testid="ioc-panel" /> }));
vi.mock('./ConfidenceTrendChart', () => ({
  ConfidenceTrendChart: () => <div data-testid="confidence-trend" />,
}));
vi.mock('./CampaignOverlapChart', () => ({
  CampaignOverlapChart: () => <div data-testid="overlap-chart" />,
}));
vi.mock('./PlatformFlowChart', () => ({
  PlatformFlowChart: () => <div data-testid="platform-flow" />,
}));
vi.mock('@/features/network/CoordinationNetworkGraph', () => ({
  CoordinationNetworkGraph: () => <div data-testid="network-graph" />,
}));
vi.mock('@/features/guardian/GuardianWorkflowPanel', () => ({
  GuardianWorkflowPanel: () => <div data-testid="guardian-workflow-panel" />,
}));
vi.mock('@/features/review/AnalystReviewPanel', () => ({
  AnalystReviewPanel: () => <div data-testid="analyst-review-panel" />,
}));

const mockCampaign: CampaignDto = {
  campaign_id: 'c1',
  name: 'Op Alpha',
  slug: 'op-alpha',
  status: 'under_review',
  coordination_score: 0.87,
  platforms: ['twitter'],
  account_count: 120,
  observation_count: 540,
  edge_count: 200,
  first_activity_at: '2026-05-01T00:00:00Z',
  last_activity_at: '2026-05-10T00:00:00Z',
  coordination_types: [],
  confidence_structural: 0.9,
  confidence_temporal: 0.85,
  confidence_content: 0.82,
  confidence_behavioral: 0.88,
  peak_activity_at: '2026-05-07T14:00:00Z',
  primary_narratives: null,
  primary_hashtags: null,
  primary_urls: null,
  target_entities: null,
  signal_flags: null,
  public_summary: null,
  detected_by: 'auto',
  confirmed_by: null,
  confirmed_at: null,
  review_notes: null,
};

function makeWrapper() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return function wrapper({ children }: { children: React.ReactNode }) {
    return (
      <QueryClientProvider client={qc}>
        <ToastProvider>{children}</ToastProvider>
      </QueryClientProvider>
    );
  };
}

describe('CampaignDetailView (assembled)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({ isAuthenticated: true });
  });

  it('renders the headline panels for a loaded campaign', async () => {
    (apiClient as ReturnType<typeof vi.fn>).mockResolvedValue(mockCampaign);
    render(<CampaignDetailView />, { wrapper: makeWrapper() });
    await waitFor(() => expect(screen.getByTestId('summary-panel')).toBeInTheDocument());
    expect(screen.getByTestId('evidence-feed')).toBeInTheDocument();
    expect(screen.getByTestId('network-graph')).toBeInTheDocument();
  });

  it('renders GuardianWorkflowPanel for guardian role', async () => {
    (authHook.useAuth as ReturnType<typeof vi.fn>).mockReturnValue({
      data: { role: 'guardian', trust_score: 0.9 },
    });
    (apiClient as ReturnType<typeof vi.fn>).mockResolvedValue(mockCampaign);
    render(<CampaignDetailView />, { wrapper: makeWrapper() });
    await waitFor(() => expect(screen.getByTestId('guardian-workflow-panel')).toBeInTheDocument());
  });

  it('contains no placeholder strings from earlier task stubs', async () => {
    (apiClient as ReturnType<typeof vi.fn>).mockResolvedValue(mockCampaign);
    render(<CampaignDetailView />, { wrapper: makeWrapper() });
    await waitFor(() => expect(screen.getByText('Op Alpha')).toBeInTheDocument());
    expect(screen.queryByText(/TODO|TBD|placeholder/i)).toBeNull();
  });
});
