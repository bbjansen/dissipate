'use client';

import { useRouter } from 'next/navigation';

export function CampaignCompareLoading() {
  return (
    <div className="space-y-4 p-6">
      <div className="flex items-center gap-3">
        <div className="h-4 w-20 animate-pulse rounded bg-gray-800" />
        <div className="h-5 w-48 animate-pulse rounded bg-gray-800" />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="h-[400px] animate-pulse rounded-lg bg-gray-800/50" />
        <div className="h-[400px] animate-pulse rounded-lg bg-gray-800/50" />
      </div>
    </div>
  );
}

export function CampaignCompareError() {
  const router = useRouter();
  return (
    <div className="flex flex-col items-center justify-center p-12 text-center">
      <div className="mb-4 rounded-full bg-red-500/10 p-4">
        <svg
          className="h-8 w-8 text-red-400"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1.5}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 9v3.75m0 3.75h.008v.008H12v-.008zm0 0a.375.375 0 11-.001-.001.375.375 0 01.001.001zM21 12a9 9 0 11-18 0 9 9 0 0118 0z"
          />
        </svg>
      </div>
      <p className="text-lg font-medium text-content">Unable to load campaigns</p>
      <p className="mt-1 text-xs text-content-secondary">
        One or both campaigns could not be found.
      </p>
      <button
        onClick={() => router.push('/campaigns')}
        className="mt-4 rounded-md border border-border px-4 py-2 text-xs text-content transition-colors hover:border-gray-600 hover:text-content"
      >
        Back to campaigns
      </button>
    </div>
  );
}

export function CampaignCompareBreadcrumb() {
  const router = useRouter();
  return (
    <div className="flex items-center gap-3">
      <button
        onClick={() => router.push('/campaigns')}
        className="flex items-center gap-1.5 shrink-0 rounded-md px-2 py-1 text-xs text-content-secondary transition-colors hover:bg-white/[0.04] hover:text-content"
      >
        <svg
          className="h-4 w-4"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
        </svg>
        Campaigns
      </button>
      <svg
        className="h-4 w-4 shrink-0 text-gray-700"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={1.5}
      >
        <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
      </svg>
      <h1 className="text-lg font-bold text-content">Campaign Comparison</h1>
    </div>
  );
}
