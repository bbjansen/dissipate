import { Suspense } from 'react';
import { CampaignFilterProvider } from '@/features/campaigns/campaign-filter-context';
import { CampaignsPageInner } from '@/features/campaigns/campaigns.page';
import { WorkspaceLoadingFallback } from '@/shared/components/workspace-loading-fallback';

export default function CampaignsPage() {
  return (
    <Suspense fallback={<WorkspaceLoadingFallback />}>
      <CampaignFilterProvider>
        <CampaignsPageInner />
      </CampaignFilterProvider>
    </Suspense>
  );
}
