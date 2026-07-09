'use client';

import { useRouter } from 'next/navigation';
import clsx from 'clsx';
import { useAccountCampaigns } from './hooks/use-accounts';
import { AccountEmptyState } from './account-empty-state';
import { LoadingSkeleton } from '@/shared/components/loading-skeleton';

interface Props {
  accountId: string;
}

const STATUS_STYLE: Record<string, { bg: string; text: string }> = {
  candidate: { bg: 'bg-gray-800/60', text: 'text-content-secondary' },
  detected: { bg: 'bg-blue-900/40', text: 'text-blue-300' },
  under_review: { bg: 'bg-amber-900/40', text: 'text-amber-300' },
  confirmed: { bg: 'bg-red-900/40', text: 'text-red-300' },
  disputed: { bg: 'bg-orange-900/40', text: 'text-orange-300' },
  superseded: { bg: 'bg-purple-900/40', text: 'text-purple-300' },
  retracted: { bg: 'bg-gray-700/40', text: 'text-content-secondary' },
  archived: { bg: 'bg-gray-700/40', text: 'text-content-muted' },
};

function threatDotColor(score: number): string {
  if (score >= 0.8) return 'bg-red-400';
  if (score >= 0.6) return 'bg-amber-400';
  if (score >= 0.3) return 'bg-yellow-400';
  return 'bg-emerald-400';
}

function scoreTextColor(score: number): string {
  if (score >= 0.8) return 'text-red-400';
  if (score >= 0.6) return 'text-amber-400';
  if (score >= 0.3) return 'text-yellow-400';
  return 'text-emerald-400';
}

export function AccountCampaignList({ accountId }: Props) {
  const router = useRouter();
  const { data: campaigns, isLoading, isError, refetch } = useAccountCampaigns(accountId);

  if (isLoading) {
    return <LoadingSkeleton count={2} className="h-20" />;
  }

  if (isError) {
    return (
      <div className="text-center">
        <p className="text-xs text-red-400">Failed to load campaigns.</p>
        <button
          onClick={() => refetch()}
          className="mt-2 rounded-lg border border-border bg-gray-800 px-3 py-1 text-xs text-content transition-colors hover:border-gray-600 hover:bg-gray-700"
        >
          Retry
        </button>
      </div>
    );
  }

  const list = campaigns ?? [];

  return (
    <div className="space-y-2">
      {list.length === 0 ? (
        <AccountEmptyState
          feature="linked campaigns"
          connectedEmptyMessage="Not associated with any campaigns"
        />
      ) : (
        <div className="space-y-2">
          {list.map((campaign) => {
            const statusStyle = STATUS_STYLE[campaign.status] ?? STATUS_STYLE.candidate;

            return (
              <button
                key={campaign.campaign_id}
                onClick={() => router.push(`/campaigns/${campaign.campaign_id}`)}
                className="w-full rounded-lg bg-white/[0.02] p-3 text-left transition-all hover:bg-white/[0.04]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-content">
                      {campaign.name ??
                        campaign.slug ??
                        `Campaign ${campaign.campaign_id.slice(0, 8)}`}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <span
                        className={clsx(
                          'inline-flex rounded-full px-2 py-0.5 text-[10px] font-medium',
                          statusStyle.bg,
                          statusStyle.text
                        )}
                      >
                        {campaign.status.replace(/_/g, ' ')}
                      </span>
                      <span className="text-[10px] text-content-muted">
                        {campaign.account_count} accounts
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-shrink-0 items-center gap-1.5">
                    <span
                      className={clsx(
                        'h-2 w-2 rounded-full',
                        threatDotColor(campaign.coordination_score)
                      )}
                    />
                    <span
                      className={clsx(
                        'font-mono tabular-nums text-xs font-semibold',
                        scoreTextColor(campaign.coordination_score)
                      )}
                    >
                      {campaign.coordination_score.toFixed(2)}
                    </span>
                  </div>
                </div>
                <div className="mt-1 text-[10px] text-content-muted">Member</div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
