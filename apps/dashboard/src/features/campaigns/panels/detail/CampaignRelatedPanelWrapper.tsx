'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { useCampaignDetailContext } from '@/features/campaigns/CampaignDetailContext';
import { CampaignRelatedPanel } from '@/features/campaigns/CampaignRelatedPanel';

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
