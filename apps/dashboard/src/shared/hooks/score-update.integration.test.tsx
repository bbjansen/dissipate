import { renderHook, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useCampaignSocket } from './use-campaign-socket.hook';
import { useUiStore } from '@/store/ui.store';
import { ToastProvider } from '@/shared/components/toast-provider';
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
      <QueryClientProvider client={qc}>
        <ToastProvider>{children}</ToastProvider>
      </QueryClientProvider>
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
      <QueryClientProvider client={qc}>
        <ToastProvider>{children}</ToastProvider>
      </QueryClientProvider>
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
    const updatedCampaign = qc.getQueryData<{
      name: string;
      coordination_score: number;
      last_scored_at: string;
    }>(['campaign', 'c1']);
    expect(updatedCampaign?.coordination_score).toBe(0.85);
    expect(updatedCampaign?.last_scored_at).toBe('2026-05-17T10:05:00Z');
    // The spread-update must preserve unrelated fields on the cached campaign.
    expect(updatedCampaign?.name).toBe('Op Alpha');
  });
});
