'use client';

import { StatCompare } from './campaign-compare-atoms';
import type { CampaignDto } from './campaign.types';

interface CampaignCompareOverlapProps {
  campA: CampaignDto;
  campB: CampaignDto;
  overlappingAccounts: string[];
}

export function CampaignCompareOverlap({
  campA,
  campB,
  overlappingAccounts,
}: CampaignCompareOverlapProps) {
  return (
    <div className="rounded-lg bg-white/[0.02] p-5 space-y-4">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-content-secondary">
        Account Overlap
      </h3>
      <div className="grid grid-cols-3 gap-4">
        <StatCompare
          label="Total Accounts"
          valueA={
            <span className="text-lg font-bold">{(campA.account_count ?? 0).toLocaleString()}</span>
          }
          valueB={
            <span className="text-lg font-bold">{(campB.account_count ?? 0).toLocaleString()}</span>
          }
        />
        <StatCompare
          label="Observations"
          valueA={
            <span className="text-lg font-bold">
              {(campA.observation_count ?? 0).toLocaleString()}
            </span>
          }
          valueB={
            <span className="text-lg font-bold">
              {(campB.observation_count ?? 0).toLocaleString()}
            </span>
          }
        />
        <StatCompare
          label="Edges"
          valueA={
            <span className="text-lg font-bold">{(campA.edge_count ?? 0).toLocaleString()}</span>
          }
          valueB={
            <span className="text-lg font-bold">{(campB.edge_count ?? 0).toLocaleString()}</span>
          }
        />
      </div>

      {overlappingAccounts.length > 0 ? (
        <div className="rounded-md bg-amber-500/5 border border-amber-500/20 p-3">
          <div className="flex items-center gap-2 mb-2">
            <svg
              className="h-4 w-4 text-amber-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
              />
            </svg>
            <span className="text-xs font-semibold text-amber-400">
              {overlappingAccounts.length} overlapping account
              {overlappingAccounts.length !== 1 ? 's' : ''} detected
            </span>
          </div>
          <div className="flex flex-wrap gap-1">
            {overlappingAccounts.slice(0, 20).map((id) => (
              <a
                key={id}
                href={`/accounts/${id}`}
                className="rounded-md bg-amber-500/10 px-2 py-0.5 text-[10px] font-mono text-amber-300 ring-1 ring-amber-500/20 hover:bg-amber-500/20 transition-colors"
              >
                {id.length > 12 ? `${id.slice(0, 8)}...${id.slice(-4)}` : id}
              </a>
            ))}
            {overlappingAccounts.length > 20 && (
              <span className="text-xs text-amber-500">
                +{overlappingAccounts.length - 20} more
              </span>
            )}
          </div>
        </div>
      ) : (
        <p className="text-xs text-content-muted">
          No overlapping accounts found in the loaded graph data.
        </p>
      )}
    </div>
  );
}
