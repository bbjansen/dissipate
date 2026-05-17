import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '@/shared/api/api.client'
import toast from 'react-hot-toast'

type ReviewAction = 'confirm' | 'dispute' | 'retract' | 'defer' | null

export function useAnalystReview(campaignId: string) {
  const qc = useQueryClient()
  const [pendingAction, setPendingAction] = useState<ReviewAction>(null)

  function invalidate() {
    qc.invalidateQueries({ queryKey: ['campaign', campaignId] })
    qc.invalidateQueries({ queryKey: ['campaigns'] })
  }

  const confirmMutation = useMutation({
    mutationFn: (body: { confidence_annotation: number; review_note: string }) =>
      apiClient(`/v1/campaigns/${campaignId}/confirm`, { method: 'POST', body }),
    onSuccess: () => {
      invalidate()
      toast.success('Vote recorded.')
      setPendingAction(null)
    },
    onError: () => toast.error('Confirm failed. Please try again.'),
  })

  const disputeMutation = useMutation({
    mutationFn: (body: { dispute_reason: string; review_note: string; confidence_annotation: number }) =>
      apiClient(`/v1/campaigns/${campaignId}/dispute`, { method: 'POST', body }),
    onSuccess: () => { invalidate(); toast.success('Dispute recorded.'); setPendingAction(null) },
    onError: () => toast.error('Dispute failed. Please try again.'),
  })

  const retractMutation = useMutation({
    mutationFn: (body: { retract_reason: string; review_note: string }) =>
      apiClient(`/v1/campaigns/${campaignId}/retract`, { method: 'POST', body }),
    onSuccess: () => { invalidate(); toast.success('Campaign retracted.'); setPendingAction(null) },
    onError: () => toast.error('Retraction failed. Please try again.'),
  })

  const deferMutation = useMutation({
    mutationFn: () => apiClient(`/v1/campaigns/${campaignId}/defer`, { method: 'POST' }),
    onSuccess: () => { invalidate(); toast.success('Campaign deferred 24h.'); setPendingAction(null) },
  })

  return { pendingAction, setPendingAction, confirmMutation, disputeMutation, retractMutation, deferMutation }
}
