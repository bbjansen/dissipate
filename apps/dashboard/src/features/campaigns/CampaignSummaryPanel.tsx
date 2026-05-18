import { StatusBadge } from '@/shared/components/StatusBadge'
import { ConfidenceBar } from '@/shared/components/ConfidenceBar'
import type { CampaignDto } from './campaign.types'

interface Props { campaign: CampaignDto }

export function CampaignSummaryPanel({ campaign }: Props) {
  const fmt = (d: string | null) => d ? new Date(d).toLocaleDateString() : '—'
  const displayName = campaign.name ?? `Campaign ${campaign.slug}`

  const breakdown = {
    structural: campaign.confidence_structural ?? 0,
    temporal: campaign.confidence_temporal ?? 0,
    content: campaign.confidence_content ?? 0,
    behavioral: campaign.confidence_behavioral ?? 0,
  }

  return (
    <section aria-label="Campaign summary" className="rounded-lg bg-gray-900 p-5 space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-white">{displayName}</h2>
        <StatusBadge status={campaign.status} />
      </div>

      <div className="space-y-1">
        <p className="text-xs text-gray-400 uppercase tracking-wide">Coordination score</p>
        <ConfidenceBar value={campaign.coordination_score} />
      </div>

      <div className="grid grid-cols-2 gap-2 text-sm">
        {(['structural','temporal','content','behavioral'] as const).map(k => (
          <div key={k} className="flex items-center justify-between">
            <span className="capitalize text-gray-400">{k}</span>
            <ConfidenceBar value={breakdown[k]} />
          </div>
        ))}
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
        <dt className="text-gray-400">Platforms</dt>
        <dd className="text-white">{campaign.platforms.join(', ') || '—'}</dd>
        <dt className="text-gray-400">Accounts</dt>
        <dd className="text-white">{(campaign.account_count ?? 0).toLocaleString()}</dd>
        <dt className="text-gray-400">First activity</dt>
        <dd className="text-white">{fmt(campaign.first_activity_at)}</dd>
        <dt className="text-gray-400">Last activity</dt>
        <dd className="text-white">{fmt(campaign.last_activity_at)}</dd>
        <dt className="text-gray-400">Observations</dt>
        <dd className="text-white">{(campaign.observation_count ?? 0).toLocaleString()}</dd>
        <dt className="text-gray-400">Edges</dt>
        <dd className="text-white">{(campaign.edge_count ?? 0).toLocaleString()}</dd>
      </dl>

      {(campaign.primary_narratives ?? []).length > 0 && (
        <div>
          <p className="text-xs text-gray-400 uppercase tracking-wide mb-1">Narratives</p>
          <div className="flex flex-wrap gap-1">
            {campaign.primary_narratives!.map((n, i) => (
              <span key={i} className="rounded bg-gray-800 px-2 py-0.5 text-xs text-gray-300">{n}</span>
            ))}
          </div>
        </div>
      )}

      {(campaign.primary_hashtags ?? []).length > 0 && (
        <div>
          <p className="text-xs text-gray-400 uppercase tracking-wide mb-1">Hashtags</p>
          <div className="flex flex-wrap gap-1">
            {campaign.primary_hashtags!.map((h, i) => (
              <span key={i} className="rounded bg-blue-900/40 px-2 py-0.5 text-xs text-blue-300">#{h}</span>
            ))}
          </div>
        </div>
      )}

      {(campaign.target_entities ?? []).length > 0 && (
        <div>
          <p className="text-xs text-gray-400 uppercase tracking-wide mb-1">Target entities</p>
          <div className="flex flex-wrap gap-1">
            {campaign.target_entities!.map((e, i) => (
              <span key={i} className="rounded bg-red-900/30 px-2 py-0.5 text-xs text-red-300">{e}</span>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
