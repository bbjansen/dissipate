import { useEffect, useRef } from 'react'
import { io, Socket } from 'socket.io-client'
import { useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { useUiStore } from '@/store/ui.store'
import type {
  ScoreUpdatePayload,
  CampaignAlertPayload,
  CampaignStateResetPayload,
} from '@/shared/types/socket.types'
import type { CampaignDto } from '@/features/campaigns/campaign.types'

interface Options {
  analystId: string
  campaignId: string
}

const WS_URL = process.env.NEXT_PUBLIC_WS_URL ?? 'http://localhost:3002'

export function useCampaignSocket({ analystId, campaignId }: Options) {
  const qc = useQueryClient()
  const { upsertLiveScore } = useUiStore()
  const socketRef = useRef<Socket | null>(null)

  useEffect(() => {
    const socket = io(WS_URL, {
      withCredentials: true,
      transports: ['websocket'],
    })
    socketRef.current = socket

    socket.emit('join', `analyst:${analystId}`)
    socket.emit('join', `campaign:${campaignId}`)

    socket.on('score_update', (payload: ScoreUpdatePayload) => {
      for (const score of payload.scores) {
        upsertLiveScore(score.account_pseudonym, {
          automation_score: score.automation_score,
          coordination_score: score.coordination_score,
          updated_at: score.updated_at,
        })
      }
      qc.setQueryData(['campaign', campaignId], (old: CampaignDto | undefined) => {
        if (!old) return old
        const latestScore = payload.scores.find(
          (s) => s.account_pseudonym === (old as CampaignDto & { primary_account_pseudonym?: string }).primary_account_pseudonym
        )
        if (!latestScore) return old
        return {
          ...old,
          automation_score: latestScore.automation_score,
          coordination_score: latestScore.coordination_score,
          last_scored_at: latestScore.updated_at,
        }
      })
    })

    socket.on('campaign_alert', (payload: CampaignAlertPayload) => {
      if (payload.campaign_id === campaignId) {
        qc.invalidateQueries({ queryKey: ['campaign', campaignId] })
        toast(payload.message, { icon: '🔔' })
      }
      qc.invalidateQueries({ queryKey: ['campaigns'] })
    })

    socket.on('campaign_state_reset', (payload: CampaignStateResetPayload) => {
      payload.campaign_ids.forEach(id => {
        qc.invalidateQueries({ queryKey: ['campaign', id] })
      })
      qc.invalidateQueries({ queryKey: ['campaigns'] })
      toast(`Campaign states reset: ${payload.reason}`, {
        icon: '⚠️',
        style: { background: '#78350f', color: '#fef3c7' },
      })
    })

    return () => {
      socket.disconnect()
    }
  }, [analystId, campaignId, qc, upsertLiveScore])

  return socketRef
}
