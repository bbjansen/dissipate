import { Suspense } from 'react';
import { CampaignFilterProvider } from '@/features/campaigns/CampaignFilterContext';
import { CampaignsPageInner } from '@/features/campaigns/campaigns.page';
import { WorkspaceLoadingFallback } from '@/shared/components/WorkspaceLoadingFallback';

export default function CampaignsPage() {
  return (
    <Suspense fallback={<WorkspaceLoadingFallback />}>
      <CampaignFilterProvider>
        <CampaignsPageInner />
      </CampaignFilterProvider>
    </Suspense>
  );
}
