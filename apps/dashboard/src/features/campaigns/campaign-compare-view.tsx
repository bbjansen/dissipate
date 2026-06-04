'use client';

import { useSearchParams } from 'next/navigation';
import { useCampaignDetail } from './campaign-detail-view.hook';
import { CampaignHeader } from './campaign-compare-atoms';
import { CampaignCompareConfidence } from './campaign-compare-confidence';
import { CampaignComparePlatforms } from './campaign-compare-platforms';
import { CampaignCompareOverlap } from './campaign-compare-overlap';
import { CampaignCompareSharedIntel } from './campaign-compare-shared-intel';
import { CampaignCompareSelector } from './campaign-compare-selector';
import {
  CampaignCompareBreadcrumb,
  CampaignCompareError,
  CampaignCompareLoading,
} from './campaign-compare-states';
import { findOverlappingAccounts, findSharedItems } from './campaign-compare.util';
import { CampaignTimelinePanel } from './campaign-timeline-panel';

export default function CampaignCompareView() {
  const searchParams = useSearchParams();
  const idA = searchParams.get('a') ?? '';
  const idB = searchParams.get('b') ?? '';

  const detailA = useCampaignDetail(idA);
  const detailB = useCampaignDetail(idB);

  const isLoading = detailA.isLoading || detailB.isLoading;
  const isError = detailA.isError || detailB.isError;

  if (!idA || !idB) {
    return <CampaignCompareSelector />;
  }

  if (isLoading) {
    return <CampaignCompareLoading />;
  }

  if (isError || !detailA.campaign || !detailB.campaign) {
    return <CampaignCompareError />;
  }

  const campA = detailA.campaign;
  const campB = detailB.campaign;
  const nameA = campA.name ?? `Campaign ${campA.slug}`;
  const nameB = campB.name ?? `Campaign ${campB.slug}`;

  const overlappingAccounts = findOverlappingAccounts(detailA.graphData, detailB.graphData);
  const sharedPlatforms = findSharedItems(campA.platforms, campB.platforms);
  const sharedNarratives = findSharedItems(
    campA.primary_narratives ?? [],
    campB.primary_narratives ?? []
  );
  const sharedHashtags = findSharedItems(
    campA.primary_hashtags ?? [],
    campB.primary_hashtags ?? []
  );

  return (
    <div className="space-y-5 p-6">
      <CampaignCompareBreadcrumb />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <CampaignHeader campaign={campA} color="#06b6d4" />
        <CampaignHeader campaign={campB} color="#a855f7" />
      </div>

      <CampaignCompareConfidence campA={campA} campB={campB} nameA={nameA} nameB={nameB} />

      <CampaignComparePlatforms
        campA={campA}
        campB={campB}
        nameA={nameA}
        nameB={nameB}
        sharedPlatforms={sharedPlatforms}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div>
          <p className="mb-2 text-[10px] font-medium uppercase tracking-wider text-content-muted">
            {nameA}
          </p>
          <CampaignTimelinePanel
            data={detailA.timelineData}
            peakActivity={campA.peak_activity_at ?? null}
            firstObserved={campA.first_activity_at}
            lastObserved={campA.last_activity_at}
          />
        </div>
        <div>
          <p className="mb-2 text-[10px] font-medium uppercase tracking-wider text-content-muted">
            {nameB}
          </p>
          <CampaignTimelinePanel
            data={detailB.timelineData}
            peakActivity={campB.peak_activity_at ?? null}
            firstObserved={campB.first_activity_at}
            lastObserved={campB.last_activity_at}
          />
        </div>
      </div>

      <CampaignCompareOverlap
        campA={campA}
        campB={campB}
        overlappingAccounts={overlappingAccounts}
      />

      <CampaignCompareSharedIntel
        sharedNarratives={sharedNarratives}
        sharedHashtags={sharedHashtags}
      />
    </div>
  );
}
