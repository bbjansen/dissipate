'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { useCampaignDetailContext } from '@/features/campaigns/campaign-detail-context';
import { CampaignRelatedPanel } from '@/features/campaigns/campaign-related-panel';

export function CampaignRelatedPanelWrapper(_props: IDockviewPanelProps) {
  const { campaign, campaignId, relatedCampaigns, isLoadingRelated } = useCampaignDetailContext();
  if (!campaign) return null;
  return (
    <PanelShell>
      <CampaignRelatedPanel
        campaigns={relatedCampaigns}
        isLoading={isLoadingRelated}
        currentNarratives={campaign.primary_narratives}
        currentHashtags={campaign.primary_hashtags}
        currentCampaignId={campaignId}
      />
    </PanelShell>
  );
}
