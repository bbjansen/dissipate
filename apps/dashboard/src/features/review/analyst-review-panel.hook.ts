import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/shared/api/api.client';
import { useToast } from '@/shared/components/toast-provider';

type ReviewAction = 'confirm' | 'dispute' | 'retract' | 'defer' | null;

export function useAnalystReview(campaignId: string) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [pendingAction, setPendingAction] = useState<ReviewAction>(null);

  function invalidate() {
    qc.invalidateQueries({ queryKey: ['campaign', campaignId] });
    qc.invalidateQueries({ queryKey: ['campaigns'] });
  }

  const confirmMutation = useMutation({
    mutationFn: (body: { confidence_annotation: number; review_note: string }) =>
      apiClient(`/v1/campaigns/${campaignId}/confirm`, { method: 'POST', body }),
    onSuccess: () => {
      invalidate();
      toast('Vote recorded.', 'success');
      setPendingAction(null);
    },
    onError: () => toast('Confirm failed. Please try again.', 'error'),
  });

  const disputeMutation = useMutation({
    mutationFn: (body: {
      dispute_reason: string;
      review_note: string;
      confidence_annotation: number;
    }) => apiClient(`/v1/campaigns/${campaignId}/dispute`, { method: 'POST', body }),
    onSuccess: () => {
      invalidate();
      toast('Dispute recorded.', 'success');
      setPendingAction(null);
    },
    onError: () => toast('Dispute failed. Please try again.', 'error'),
  });

  const retractMutation = useMutation({
    mutationFn: (body: { retract_reason: string; review_note: string }) =>
      apiClient(`/v1/campaigns/${campaignId}/retract`, { method: 'POST', body }),
    onSuccess: () => {
      invalidate();
      toast('Campaign retracted.', 'success');
      setPendingAction(null);
    },
    onError: () => toast('Retraction failed. Please try again.', 'error'),
  });

  const deferMutation = useMutation({
    mutationFn: () => apiClient(`/v1/campaigns/${campaignId}/defer`, { method: 'POST' }),
    onSuccess: () => {
      invalidate();
      toast('Campaign deferred 24h.', 'success');
      setPendingAction(null);
    },
  });

  return {
    pendingAction,
    setPendingAction,
    confirmMutation,
    disputeMutation,
    retractMutation,
    deferMutation,
  };
}
