import { renderHook, act } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useCampaignSocket } from './useCampaignSocket.hook'
import type { CampaignStateResetPayload } from '@/shared/types/socket.types'

const mockOn = vi.fn()
const mockOff = vi.fn()
const mockEmit = vi.fn()
const mockDisconnect = vi.fn()

const handlers: Record<string, (payload: unknown) => void> = {}
const mockSocket = {
  on: (event: string, cb: (payload: unknown) => void) => { handlers[event] = cb },
  off: mockOff,
  emit: mockEmit,
  disconnect: mockDisconnect,
  connected: true,
}
vi.mock('socket.io-client', () => ({ io: vi.fn(() => mockSocket) }))

vi.mock('react-hot-toast', () => ({ __esModule: true, default: vi.fn() }))

import toast from 'react-hot-toast'

describe('campaign_state_reset handler', () => {
  it('calls toast and invalidates all campaign IDs in the payload', async () => {
    const qc = new QueryClient()
    const invalidateSpy = vi.spyOn(qc, 'invalidateQueries')
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    )
    renderHook(() => useCampaignSocket({ analystId: 'u1', campaignId: 'c1' }), { wrapper })

    const payload: CampaignStateResetPayload = {
      campaign_ids: ['c1', 'c2', 'c3'],
      reason: 'FedRecover model rollback',
      model_version: '2.1.0',
    }

    act(() => { handlers['campaign_state_reset'](payload) })

    expect(toast).toHaveBeenCalledWith(
      expect.stringContaining('FedRecover model rollback'),
      expect.objectContaining({ icon: '⚠️' })
    )
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['campaign', 'c1'] })
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['campaign', 'c2'] })
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['campaign', 'c3'] })
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['campaigns'] })
  })

  it('invalidates campaigns in reset list even when not the currently viewed campaign', () => {
    const qc = new QueryClient()
    const invalidateSpy = vi.spyOn(qc, 'invalidateQueries')
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    )
    renderHook(() => useCampaignSocket({ analystId: 'u1', campaignId: 'c99' }), { wrapper })

    const payload: CampaignStateResetPayload = {
      campaign_ids: ['c1', 'c2'],
      reason: 'FedRecover',
      model_version: '2.0.0',
    }

    act(() => { handlers['campaign_state_reset'](payload) })

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['campaign', 'c1'] })
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['campaign', 'c2'] })
    expect(invalidateSpy).not.toHaveBeenCalledWith({ queryKey: ['campaign', 'c99'] })
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['campaigns'] })
  })
})
