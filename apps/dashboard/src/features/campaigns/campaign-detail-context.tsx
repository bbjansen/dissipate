'use client';

import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { useCampaignDetail } from './campaign-detail-view.hook';
import { useAuth } from '@/shared/hooks/use-auth.hook';
import { useBookmarks } from '@/shared/hooks/use-bookmarks.hook';
import { useToast } from '@/shared/components/toast-provider';
import type { CampaignDto, RelatedCampaignDto } from './campaign.types';
import type { GraphDto } from '@/features/network/network.util';
import type { BotScoreData } from './bot-score-breakdown-panel';

// ---------------------------------------------------------------------------
// Timeline point (matches hook)
// ---------------------------------------------------------------------------

interface TimelinePoint {
  timestamp: string;
  observation_count: number;
  coordination_score: number;
}

// ---------------------------------------------------------------------------
// Context value
// ---------------------------------------------------------------------------

export interface CampaignDetailContextValue {
  campaignId: string;
  campaign: CampaignDto | null;
  isLoading: boolean;
  isError: boolean;
  timelineData: TimelinePoint[];
  graphData: GraphDto;
  relatedCampaigns: RelatedCampaignDto[];
  isLoadingRelated: boolean;
  botScoreData: BotScoreData;
  isGuardianRole: boolean;
  userTrustScore: number;
  isBookmarkedCampaign: boolean;
  toggleCampaignBookmark: () => void;
  displayName: string;
}

const CampaignDetailContext = createContext<CampaignDetailContextValue | null>(null);

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

interface Props {
  campaignId: string;
  children: ReactNode;
}

export function CampaignDetailProvider({ campaignId, children }: Props) {
  const {
    campaign,
    isLoading,
    isError,
    timelineData,
    graphData,
    relatedCampaigns,
    isLoadingRelated,
  } = useCampaignDetail(campaignId);

  const { data: authUser } = useAuth();
  const { isBookmarked, toggleBookmark } = useBookmarks();
  const { toast } = useToast();
  const [_selectedNode, setSelectedNode] = useState<string | null>(null);

  // Keep setSelectedNode accessible but suppress the unused warning
  void _selectedNode;
  void setSelectedNode;

  const isGuardianRole = authUser?.role === 'guardian' || authUser?.role === 'staff';
  const userTrustScore = isGuardianRole ? 1.0 : 0.5;
  const displayName = campaign?.name ?? `Campaign ${campaign?.slug ?? campaignId}`;

  const cs = campaign?.coordination_score ?? 0;
  const botScoreData: BotScoreData = useMemo(
    () => ({
      automation_score: Math.min(1, cs * 0.95 + 0.02),
      coordination_score: cs,
      posting_regularity: Math.min(1, Math.max(0.05, cs * 0.5 - 0.05)),
      burst_score: Math.min(1, cs * 0.7 + 0.05),
      total_accounts: campaign?.account_count ?? 0,
      high_score_count: Math.round((campaign?.account_count ?? 0) * Math.min(1, cs * 0.6)),
    }),
    [cs, campaign?.account_count]
  );

  const isBookmarkedCampaign = isBookmarked(campaignId);
  const toggleCampaignBookmark = () => {
    const wasBookmarked = isBookmarked(campaignId);
    toggleBookmark(campaignId);
    toast(wasBookmarked ? 'Bookmark removed' : 'Campaign bookmarked', 'success');
  };

  const value = useMemo<CampaignDetailContextValue>(
    () => ({
      campaignId,
      campaign,
      isLoading,
      isError,
      timelineData,
      graphData,
      relatedCampaigns,
      isLoadingRelated,
      botScoreData,
      isGuardianRole,
      userTrustScore,
      isBookmarkedCampaign,
      toggleCampaignBookmark,
      displayName,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      campaignId,
      campaign,
      isLoading,
      isError,
      timelineData,
      graphData,
      relatedCampaigns,
      isLoadingRelated,
      botScoreData,
      isGuardianRole,
      userTrustScore,
      isBookmarkedCampaign,
      displayName,
    ]
  );

  return <CampaignDetailContext.Provider value={value}>{children}</CampaignDetailContext.Provider>;
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useCampaignDetailContext(): CampaignDetailContextValue {
  const ctx = useContext(CampaignDetailContext);
  if (!ctx)
    throw new Error('useCampaignDetailContext must be used inside <CampaignDetailProvider>');
  return ctx;
}
