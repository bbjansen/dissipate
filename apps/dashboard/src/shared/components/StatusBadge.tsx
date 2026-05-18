import type { CampaignState } from '@/features/campaigns/campaign.types'
import clsx from 'clsx'

const STATE_CONFIG: Record<CampaignState, { label: string; cls: string }> = {
  candidate:    { label: 'Candidate',    cls: 'bg-slate-500' },
  detected:     { label: 'Detected',     cls: 'bg-blue-500' },
  under_review: { label: 'Under Review', cls: 'bg-amber-500' },
  confirmed:    { label: 'Confirmed',    cls: 'bg-green-500' },
  disputed:     { label: 'Disputed',     cls: 'bg-orange-500' },
  retracted:    { label: 'Retracted',    cls: 'bg-red-500' },
  archived:     { label: 'Archived',     cls: 'bg-gray-700' },
  superseded:   { label: 'Superseded',   cls: 'bg-violet-500' },
}

interface Props { status: CampaignState }

export function StatusBadge({ status }: Props) {
  const cfg = STATE_CONFIG[status] ?? STATE_CONFIG.candidate
  return (
    <span className={clsx('inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase tracking-wider text-white', cfg.cls)}>
      {cfg.label}
    </span>
  )
}
