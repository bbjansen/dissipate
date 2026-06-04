'use client';

import { PLATFORM_ICONS } from './campaign.types';
import type { CampaignDto } from './campaign.types';

interface CampaignComparePlatformsProps {
  campA: CampaignDto;
  campB: CampaignDto;
  nameA: string;
  nameB: string;
  sharedPlatforms: string[];
}

function PlatformBadge({ platform, isShared }: { platform: string; isShared: boolean }) {
  return (
    <span
      className={`inline-flex items-center rounded px-2 py-1 text-xs font-bold uppercase tracking-wider ring-1 ${
        isShared
          ? 'bg-emerald-500/10 text-emerald-400 ring-emerald-500/30'
          : 'bg-gray-800 text-cyan-400 ring-gray-700'
      }`}
    >
      {PLATFORM_ICONS[platform.toLowerCase()] ?? platform.slice(0, 2).toUpperCase()}
      <span className="ml-1.5 normal-case font-medium">{platform}</span>
    </span>
  );
}

export function CampaignComparePlatforms({
  campA,
  campB,
  nameA,
  nameB,
  sharedPlatforms,
}: CampaignComparePlatformsProps) {
  const isPlatformShared = (p: string) =>
    sharedPlatforms.some((sp) => sp.toLowerCase() === p.toLowerCase());

  return (
    <div className="rounded-lg bg-white/[0.02] p-5 space-y-4">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-content-secondary">
        Platform Distribution
      </h3>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <p className="mb-2 text-[10px] font-medium uppercase tracking-wider text-content-muted">
            {nameA}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {campA.platforms.map((p) => (
              <PlatformBadge key={p} platform={p} isShared={isPlatformShared(p)} />
            ))}
          </div>
        </div>
        <div>
          <p className="mb-2 text-[10px] font-medium uppercase tracking-wider text-content-muted">
            {nameB}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {campB.platforms.map((p) => (
              <PlatformBadge key={p} platform={p} isShared={isPlatformShared(p)} />
            ))}
          </div>
        </div>
      </div>
      {sharedPlatforms.length > 0 && (
        <p className="text-xs text-emerald-400">
          {sharedPlatforms.length} shared platform{sharedPlatforms.length !== 1 ? 's' : ''}{' '}
          highlighted in green
        </p>
      )}
    </div>
  );
}
