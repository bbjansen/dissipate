import { renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '@/shared/components/toast-provider';
import { useCampaignSocket } from './use-campaign-socket.hook';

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

function wrapper({ children }: { children: React.ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={qc}>
      <ToastProvider>{children}</ToastProvider>
    </QueryClientProvider>
  );
}

describe('useCampaignSocket', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('joins analyst and campaign rooms on mount', () => {
    renderHook(() => useCampaignSocket({ analystId: 'u1', campaignId: 'c1' }), { wrapper });
    expect(mockEmit).toHaveBeenCalledWith('join', 'analyst:u1');
    expect(mockEmit).toHaveBeenCalledWith('join', 'campaign:c1');
  });

  it('registers listeners for score_update, campaign_alert, campaign_state_reset', () => {
    renderHook(() => useCampaignSocket({ analystId: 'u1', campaignId: 'c1' }), { wrapper });
    const registeredEvents = mockOn.mock.calls.map((c: unknown[]) => c[0]);
    expect(registeredEvents).toContain('score_update');
    expect(registeredEvents).toContain('campaign_alert');
    expect(registeredEvents).toContain('campaign_state_reset');
  });

  it('disconnects on unmount', () => {
    const { unmount } = renderHook(() => useCampaignSocket({ analystId: 'u1', campaignId: 'c1' }), {
      wrapper,
    });
    unmount();
    expect(mockDisconnect).toHaveBeenCalledTimes(1);
  });
});
