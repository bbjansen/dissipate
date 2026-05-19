'use client'

import { useRouter } from 'next/navigation'
import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace'
import { useEntityDetailContext } from '@/features/entities/EntityDetailContext'

const PLATFORM_COLORS: Record<string, string> = {
  twitter: '#1d9bf0',
  x: '#1d9bf0',
  facebook: '#1877f2',
  instagram: '#e4405f',
  reddit: '#ff4500',
  telegram: '#26a5e4',
  tiktok: '#ff0050',
  youtube: '#ff0000',
  mastodon: '#6364ff',
  threads: '#000000',
}

export function EntityAccountsPanelWrapper(_props: IDockviewPanelProps) {
  const { accounts, accountsLoading } = useEntityDetailContext()
  const router = useRouter()

  if (accountsLoading) {
    return (
      <PanelShell>
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="mb-2 h-10 animate-pulse rounded-lg bg-gray-800/40" />
        ))}
      </PanelShell>
    )
  }

  if (!accounts || accounts.length === 0) {
    return (
      <PanelShell>
        <div className="flex h-32 items-center justify-center text-xs text-content-muted">
          No associated accounts found
        </div>
      </PanelShell>
    )
  }

  return (
    <PanelShell className="!p-0">
      <div className="max-h-full overflow-y-auto">
        <div className="divide-y divide-gray-800/40">
          {accounts.map((acct) => {
            const platformColor =
              PLATFORM_COLORS[acct.platform.toLowerCase()] ?? '#6b7280'
            return (
              <button
                key={acct.platform_author_id}
                onClick={() =>
                  router.push(
                    `/accounts/${encodeURIComponent(acct.platform_author_id)}`,
                  )
                }
                className="flex w-full items-center gap-3 px-5 py-3 text-left transition-colors hover:bg-white/[0.04]"
              >
                <span
                  className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-content"
                  style={{ backgroundColor: platformColor }}
                >
                  {acct.platform}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-mono text-xs text-accent">
                    {acct.pseudonym ?? acct.platform_author_id}
                  </p>
                </div>
                <div className="text-right">
                  <span className="font-mono tabular-nums text-xs font-semibold text-content">
                    {acct.mention_count.toLocaleString()}
                  </span>
                  <span className="block text-[10px] text-content-muted">
                    mentions
                  </span>
                </div>
                <svg
                  className="h-4 w-4 shrink-0 text-content-muted"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M9 5l7 7-7 7"
                  />
                </svg>
              </button>
            )
          })}
        </div>
      </div>
    </PanelShell>
  )
}
