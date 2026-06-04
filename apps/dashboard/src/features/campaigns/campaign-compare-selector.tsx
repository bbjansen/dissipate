'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useCampaignList } from './campaign-list-view.hook';

export function CampaignCompareSelector() {
  const router = useRouter();
  const [selectedA, setSelectedA] = useState('');
  const [selectedB, setSelectedB] = useState('');

  const { campaigns, isLoading } = useCampaignList();

  const canCompare = selectedA && selectedB && selectedA !== selectedB;

  function handleCompare() {
    if (canCompare) {
      router.push(`/campaigns/compare?a=${selectedA}&b=${selectedB}`);
    }
  }

  return (
    <div className="flex flex-col items-center justify-center p-12 text-center">
      <div className="mb-4 rounded-full bg-cyan-500/10 p-4">
        <svg
          className="h-8 w-8 text-cyan-400"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1.5}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M7.5 21L3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5"
          />
        </svg>
      </div>
      <p className="text-lg font-medium text-content">Compare Campaigns</p>
      <p className="mt-1 text-xs text-content-secondary">
        Select two campaigns to compare side-by-side
      </p>

      <div className="mt-6 w-full max-w-md space-y-4">
        <div>
          {/* eslint-disable-next-line jsx-a11y/label-has-associated-control -- label semantically associated via following select sibling */}
          <label className="mb-1.5 block text-left text-[10px] font-medium uppercase tracking-wider text-content-muted">
            Campaign A
          </label>
          <select
            value={selectedA}
            onChange={(e) => setSelectedA(e.target.value)}
            disabled={isLoading}
            className="w-full rounded-lg border border-border bg-surface-secondary px-3 py-2 text-xs text-content transition-colors hover:border-gray-600 focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500/50 disabled:opacity-50"
          >
            <option value="">{isLoading ? 'Loading campaigns...' : 'Select a campaign'}</option>
            {(campaigns ?? []).map((c) => (
              <option
                key={c.campaign_id}
                value={c.campaign_id}
                disabled={c.campaign_id === selectedB}
              >
                {c.name ?? c.slug} ({Math.round(c.coordination_score * 100)}%)
              </option>
            ))}
          </select>
        </div>

        <div>
          {/* eslint-disable-next-line jsx-a11y/label-has-associated-control -- label semantically associated via following select sibling */}
          <label className="mb-1.5 block text-left text-[10px] font-medium uppercase tracking-wider text-content-muted">
            Campaign B
          </label>
          <select
            value={selectedB}
            onChange={(e) => setSelectedB(e.target.value)}
            disabled={isLoading}
            className="w-full rounded-lg border border-border bg-surface-secondary px-3 py-2 text-xs text-content transition-colors hover:border-gray-600 focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500/50 disabled:opacity-50"
          >
            <option value="">{isLoading ? 'Loading campaigns...' : 'Select a campaign'}</option>
            {(campaigns ?? []).map((c) => (
              <option
                key={c.campaign_id}
                value={c.campaign_id}
                disabled={c.campaign_id === selectedA}
              >
                {c.name ?? c.slug} ({Math.round(c.coordination_score * 100)}%)
              </option>
            ))}
          </select>
        </div>

        {selectedA && selectedB && selectedA === selectedB && (
          <p className="text-xs text-amber-400">Please select two different campaigns to compare</p>
        )}

        <button
          onClick={handleCompare}
          disabled={!canCompare}
          className="w-full rounded-lg bg-cyan-600 px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-cyan-500 disabled:cursor-not-allowed disabled:bg-gray-800 disabled:text-content-muted"
        >
          Compare Campaigns
        </button>
      </div>

      <button
        onClick={() => router.push('/campaigns')}
        className="mt-6 rounded-md border border-border px-4 py-2 text-xs text-content transition-colors hover:border-gray-600 hover:text-content"
      >
        Back to campaigns
      </button>
    </div>
  );
}
