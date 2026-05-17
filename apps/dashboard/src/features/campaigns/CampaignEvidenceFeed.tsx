import { useQuery } from '@tanstack/react-query'
import { apiClient } from '@/shared/api/api.client'

interface ObservationDto {
  id: string
  author_pseudonym: string
  platform: string
  timestamp: string
  text_excerpt: string
  coordination_signals: string[]
  is_hypothetical: boolean
}

interface Props { campaignId: string }

export function CampaignEvidenceFeed({ campaignId }: Props) {
  const { data: observations = [], isLoading } = useQuery<ObservationDto[]>({
    queryKey: ['campaign-observations', campaignId],
    queryFn: () => apiClient<ObservationDto[]>(`/v1/campaigns/${campaignId}/observations`),
    staleTime: 60_000,
  })

  async function flagObservation(observationId: string) {
    await apiClient(`/v1/observations/${observationId}/flag`, { method: 'POST' })
  }

  if (isLoading) {
    return <div className="animate-pulse rounded-lg bg-gray-800 h-40" />
  }

  return (
    <section aria-label="Evidence feed" className="space-y-2">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-400">Evidence Feed</h3>
      {observations.map(obs => (
        <div key={obs.id} className="rounded-lg bg-gray-900 p-3 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-xs text-blue-300">{obs.author_pseudonym}</span>
            <span className="text-xs text-gray-500">{obs.platform}</span>
            <time className="text-xs text-gray-500">
              {new Date(obs.timestamp).toLocaleString()}
            </time>
            {obs.is_hypothetical && (
              <span className="rounded bg-yellow-900 px-1.5 py-0.5 text-xs font-bold text-yellow-300">
                [HYPOTHETICAL MATCH]
              </span>
            )}
          </div>
          <p className="text-sm text-gray-300">{obs.text_excerpt}</p>
          <div className="flex flex-wrap gap-1">
            {obs.coordination_signals.map(sig => (
              <span key={sig} className="rounded bg-gray-800 px-1.5 py-0.5 text-xs text-gray-400">
                {sig}
              </span>
            ))}
          </div>
          <button
            aria-label={`Flag observation ${obs.id} as false positive`}
            onClick={() => flagObservation(obs.id)}
            className="text-xs text-red-400 hover:text-red-300"
          >
            Flag as false positive
          </button>
        </div>
      ))}
    </section>
  )
}
