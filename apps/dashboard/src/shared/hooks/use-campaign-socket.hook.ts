/* eslint-disable react-hooks/refs -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
import { useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import { useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/shared/components/toast-provider';
import { useUiStore } from '@/store/ui.store';
import type {
  ScoreUpdatePayload,
  CampaignAlertPayload,
  CampaignStateResetPayload,
} from '@/shared/types/socket.types';
import type { CampaignDto } from '@/features/campaigns/campaign.types';

interface Options {
  analystId: string;
  campaignId: string;
}

const WS_URL = process.env.NEXT_PUBLIC_WS_URL ?? 'http://localhost:3002';

export function useCampaignSocket({ analystId, campaignId }: Options) {
  const qc = useQueryClient();
  const { upsertLiveScore } = useUiStore();
  const { toast } = useToast();
  const socketRef = useRef<Socket | null>(null);
  const toastRef = useRef(toast);
  toastRef.current = toast;

  useEffect(() => {
    const socket = io(WS_URL, {
      withCredentials: true,
      transports: ['websocket'],
    });
    socketRef.current = socket;

    socket.emit('join', `analyst:${analystId}`);
    socket.emit('join', `campaign:${campaignId}`);

    socket.on('score_update', (payload: ScoreUpdatePayload) => {
      for (const score of payload.scores) {
        upsertLiveScore(score.account_pseudonym, {
          automation_score: score.automation_score,
          coordination_score: score.coordination_score,
          updated_at: score.updated_at,
        });
      }
      qc.setQueryData(['campaign', campaignId], (old: CampaignDto | undefined) => {
        if (!old) return old;
        const latestScore = payload.scores[0];
        if (!latestScore) return old;
        return {
          ...old,
          coordination_score: latestScore.coordination_score,
          last_scored_at: latestScore.updated_at,
        };
      });
    });

    socket.on('campaign_alert', (payload: CampaignAlertPayload) => {
      if (payload.campaign_id === campaignId) {
        qc.invalidateQueries({ queryKey: ['campaign', campaignId] });
        toastRef.current(payload.message, 'info');
      }
      qc.invalidateQueries({ queryKey: ['campaigns'] });
    });

    socket.on('campaign_state_reset', (payload: CampaignStateResetPayload) => {
      payload.campaign_ids.forEach((id) => {
        qc.invalidateQueries({ queryKey: ['campaign', id] });
      });
      qc.invalidateQueries({ queryKey: ['campaigns'] });
      toastRef.current(`Campaign states reset: ${payload.reason}`, 'warning');
    });

    return () => {
      socket.disconnect();
    };
  }, [analystId, campaignId, qc, upsertLiveScore]);

  return socketRef;
}
