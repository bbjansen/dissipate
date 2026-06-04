'use client';

import { Suspense } from 'react';
import CampaignCompareView from '@/features/campaigns/campaign-compare-view';

export default function CampaignComparePage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4 p-6">
          <div className="h-5 w-48 animate-pulse rounded bg-gray-800" />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="h-[400px] animate-pulse rounded-lg bg-gray-800/50" />
            <div className="h-[400px] animate-pulse rounded-lg bg-gray-800/50" />
          </div>
        </div>
      }
    >
      <CampaignCompareView />
    </Suspense>
  );
}
