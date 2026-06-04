'use client';

import { Suspense } from 'react';
import { useParams } from 'next/navigation';
import { CampaignDetailProvider } from '@/features/campaigns/CampaignDetailContext';
import { CampaignDetailPageInner } from '@/features/campaigns/campaign-detail.page';
import { WorkspaceLoadingFallback } from '@/shared/components/WorkspaceLoadingFallback';

export default function CampaignDetailPage() {
  const { id } = useParams<{ id: string }>();

  return (
    <Suspense fallback={<WorkspaceLoadingFallback />}>
      <CampaignDetailProvider campaignId={id}>
        <CampaignDetailPageInner campaignId={id} />
      </CampaignDetailProvider>
    </Suspense>
  );
}
