'use client'
import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '@/shared/api/api.client'
import {
  PLATFORM_HEX_COLORS,
  getPlatformBadge,
  PLATFORM_ICONS,
  formatRelativeTime,
} from './campaign.types'

interface ObservationDto {
  id: string
  author_pseudonym: string
  platform: string
  timestamp: string
  text_excerpt: string
  coordination_signals: string[]
  is_hypothetical: boolean
}

/** Raw shape returned by GET /v1/campaigns/:id/observations */
interface RawObservationRow {
  observation_id: string
  platform: string
  platform_author_id: string
  text_excerpt: string | null
  observed_at: string
  hashtags: string[] | null
  urls: string[] | null
  text_hash: string | null
}

/** Normalise the raw DB row into the shape the component expects */
function normaliseObservation(row: RawObservationRow): ObservationDto {
  return {
    id: row.observation_id,
    author_pseudonym: row.platform_author_id ?? 'unknown',
    platform: row.platform,
    timestamp: row.observed_at,
    text_excerpt: row.text_excerpt ?? '',
    coordination_signals: row.hashtags ?? [],
    is_hypothetical: false,
  }
}

interface AnnotationDto {
  id: string
  observation_id: string
  campaign_id: string | null
  author_id: string
  author_role: string
  content: string
  tag: AnnotationTag | null
  created_at: string
}

type AnnotationTag = 'evidence' | 'false_positive' | 'needs_review' | 'key_finding'

const TAG_CONFIG: Record<AnnotationTag, { label: string; className: string }> = {
  evidence:       { label: 'Evidence',       className: 'bg-emerald-900/60 text-emerald-300 border-emerald-700' },
  false_positive: { label: 'False Positive', className: 'bg-red-900/60 text-red-300 border-red-700' },
  needs_review:   { label: 'Needs Review',   className: 'bg-amber-900/60 text-amber-300 border-amber-700' },
  key_finding:    { label: 'Key Finding',    className: 'bg-violet-900/60 text-violet-300 border-violet-700' },
}

const TAG_OPTIONS: AnnotationTag[] = ['evidence', 'false_positive', 'needs_review', 'key_finding']

interface Props { campaignId: string }

function AnnotationForm({
  observationId,
  campaignId,
  onClose,
}: {
  observationId: string
  campaignId: string
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [content, setContent] = useState('')
  const [tag, setTag] = useState<AnnotationTag | ''>('')

  const mutation = useMutation({
    mutationFn: (body: { content: string; tag?: AnnotationTag; campaign_id?: string }) =>
      apiClient(`/v1/observations/${observationId}/annotations`, { method: 'POST', body }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['observation-annotations', observationId] })
      setContent('')
      setTag('')
      onClose()
    },
  })

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!content.trim()) return
    mutation.mutate({
      content: content.trim(),
      ...(tag ? { tag } : {}),
      campaign_id: campaignId,
    })
  }

  return (
    <form onSubmit={handleSubmit} className="mt-2 space-y-2 rounded border border-gray-700 bg-gray-800/50 p-2">
      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        placeholder="Add observation note..."
        className="w-full resize-none rounded bg-gray-900 px-2 py-1.5 text-sm text-gray-200 placeholder-gray-600 outline-none focus:ring-1 focus:ring-gray-600"
        rows={2}
      />
      <div className="flex items-center gap-2">
        <select
          value={tag}
          onChange={(e) => setTag(e.target.value as AnnotationTag | '')}
          className="rounded bg-gray-900 px-2 py-1 text-xs text-gray-300 outline-none focus:ring-1 focus:ring-gray-600"
        >
          <option value="">No tag</option>
          {TAG_OPTIONS.map(t => (
            <option key={t} value={t}>{TAG_CONFIG[t].label}</option>
          ))}
        </select>
        <div className="ml-auto flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded px-2 py-1 text-xs text-gray-400 hover:text-gray-200"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!content.trim() || mutation.isPending}
            className="rounded bg-blue-600 px-3 py-1 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50"
          >
            {mutation.isPending ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>
      {mutation.isError && (
        <p className="text-xs text-red-400">Failed to save annotation.</p>
      )}
    </form>
  )
}

function AnnotationList({ observationId }: { observationId: string }) {
  const { data: annotations = [] } = useQuery<AnnotationDto[]>({
    queryKey: ['observation-annotations', observationId],
    queryFn: () => apiClient<AnnotationDto[]>(`/v1/observations/${observationId}/annotations`),
    staleTime: 30_000,
  })

  if (annotations.length === 0) return null

  return (
    <div className="mt-1.5 space-y-1">
      {annotations.map(ann => {
        const tagCfg = ann.tag ? TAG_CONFIG[ann.tag] : null
        return (
          <div key={ann.id} className="flex items-start gap-2 rounded bg-gray-800/40 px-2 py-1">
            {tagCfg && (
              <span className={`shrink-0 rounded border px-1.5 py-0.5 text-xs ${tagCfg.className}`}>
                {tagCfg.label}
              </span>
            )}
            <p className="flex-1 text-xs text-gray-400">{ann.content}</p>
            <span className="shrink-0 text-xs text-gray-600">
              {ann.author_role}
            </span>
          </div>
        )
      })}
    </div>
  )
}

const PAGE_SIZE = 10

export function CampaignEvidenceFeed({ campaignId }: Props) {
  const [annotatingId, setAnnotatingId] = useState<string | null>(null)
  const [page, setPage] = useState(1)

  const { data: observations = [], isLoading } = useQuery<ObservationDto[]>({
    queryKey: ['campaign-observations', campaignId],
    queryFn: async () => {
      const raw = await apiClient<RawObservationRow[] | ObservationDto[]>(
        `/v1/campaigns/${campaignId}/observations`,
      )
      if (!Array.isArray(raw) || raw.length === 0) return []
      // Detect raw DB rows by the presence of observation_id
      const first = raw[0] as Record<string, unknown>
      if ('observation_id' in first) {
        return (raw as RawObservationRow[]).map(normaliseObservation)
      }
      return raw as ObservationDto[]
    },
    staleTime: 60_000,
  })

  async function flagObservation(observationId: string) {
    await apiClient(`/v1/observations/${observationId}/flag`, { method: 'POST' })
  }

  if (isLoading) {
    return <div className="animate-pulse rounded-lg bg-gray-800 h-40" />
  }

  const totalPages = Math.max(1, Math.ceil(observations.length / PAGE_SIZE))
  const pagedObservations = observations.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  return (
    <section aria-label="Evidence feed" className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-400">Evidence Feed</h3>
        {observations.length > 0 && (
          <span className="text-[10px] text-gray-500">{observations.length} observations</span>
        )}
      </div>
      {observations.length === 0 && (
        <div className="flex h-32 flex-col items-center justify-center rounded-lg border border-gray-800 bg-gray-900/50 text-center">
          <svg className="mb-2 h-6 w-6 text-gray-700" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
          </svg>
          <p className="text-sm text-gray-500">No observations linked to this campaign</p>
        </div>
      )}
      {pagedObservations.map(obs => {
        const platformKey = obs.platform.toLowerCase()
        const borderColor = PLATFORM_HEX_COLORS[platformKey] ?? '#6b7280'
        const badge = getPlatformBadge(obs.platform)
        const platformLabel = PLATFORM_ICONS[platformKey] ?? obs.platform.slice(0, 2).toUpperCase()

        return (
          <div
            key={obs.id}
            className="rounded-lg border-l-4 bg-gray-900 p-3 space-y-1.5"
            style={{ borderLeftColor: borderColor }}
          >
            {/* Header row: author, platform badge, timestamp */}
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs text-blue-300">{obs.author_pseudonym}</span>
              <span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${badge.bg} ${badge.text}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${badge.dot}`} />
                {platformLabel}
              </span>
              <time className="ml-auto shrink-0 text-xs text-gray-500" title={obs.timestamp}>
                {formatRelativeTime(obs.timestamp)}
              </time>
              {obs.is_hypothetical && (
                <span className="rounded bg-yellow-900 px-1.5 py-0.5 text-xs font-bold text-yellow-300">
                  [HYPOTHETICAL MATCH]
                </span>
              )}
            </div>

            {/* Text excerpt (truncated to 2 lines) */}
            {obs.text_excerpt && (
              <p className="text-sm leading-snug text-gray-300 line-clamp-2">
                {obs.text_excerpt}
              </p>
            )}

            {/* Coordination signals */}
            <div className="flex flex-wrap gap-1">
              {obs.coordination_signals.map(sig => (
                <span key={sig} className="rounded bg-gray-800 px-1.5 py-0.5 text-xs text-gray-400">
                  {sig}
                </span>
              ))}
            </div>

            {/* Actions */}
            <div className="flex items-center gap-3 pt-0.5">
              <button
                aria-label={`Flag observation ${obs.id} as false positive`}
                onClick={() => flagObservation(obs.id)}
                className="text-xs text-red-400 hover:text-red-300"
              >
                Flag as false positive
              </button>
              <button
                aria-label={`Annotate observation ${obs.id}`}
                onClick={() => setAnnotatingId(annotatingId === obs.id ? null : obs.id)}
                className="flex items-center gap-1 text-xs text-gray-400 hover:text-gray-200"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0115.75 21H5.25A2.25 2.25 0 013 18.75V8.25A2.25 2.25 0 015.25 6H10" />
                </svg>
                Annotate
              </button>
            </div>

            {/* Inline annotation form */}
            {annotatingId === obs.id && (
              <AnnotationForm
                observationId={obs.id}
                campaignId={campaignId}
                onClose={() => setAnnotatingId(null)}
              />
            )}

            {/* Existing annotations */}
            <AnnotationList observationId={obs.id} />
          </div>
        )
      })}
      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2">
          <button
            onClick={() => setPage(p => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="rounded border border-gray-700 px-3 py-1 text-xs text-gray-400 transition-colors hover:bg-gray-800 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed"
          >
            Previous
          </button>
          <span className="text-xs text-gray-500">
            Page {page} of {totalPages}
          </span>
          <button
            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
            className="rounded border border-gray-700 px-3 py-1 text-xs text-gray-400 transition-colors hover:bg-gray-800 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed"
          >
            Next
          </button>
        </div>
      )}
    </section>
  )
}
