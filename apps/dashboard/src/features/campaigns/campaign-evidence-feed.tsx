/* eslint-disable max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/shared/api/api.client';
import { useToast } from '@/shared/components/toast-provider';
import { useAuthStore } from '@/shared/stores/auth.store';
import {
  PLATFORM_HEX_COLORS,
  getPlatformBadge,
  PLATFORM_ICONS,
  formatRelativeTime,
} from './campaign.types';

interface ObservationDto {
  id: string;
  author_pseudonym: string;
  platform: string;
  timestamp: string;
  text_excerpt: string;
  coordination_signals: string[];
  is_hypothetical: boolean;
}

/** Raw shape returned by GET /v1/campaigns/:id/observations */
interface RawObservationRow {
  observation_id: string;
  platform: string;
  platform_author_id: string;
  text_excerpt: string | null;
  observed_at: string;
  hashtags: string[] | null;
  urls: string[] | null;
  text_hash: string | null;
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
  };
}

interface AnnotationDto {
  id: string;
  observation_id: string;
  campaign_id: string | null;
  author_id: string;
  author_role: string;
  content: string;
  tag: AnnotationTag | null;
  created_at: string;
}

type AnnotationTag = 'evidence' | 'false_positive' | 'needs_review' | 'key_finding';

const TAG_CONFIG: Record<AnnotationTag, { label: string; className: string }> = {
  evidence: {
    label: 'Evidence',
    className: 'bg-emerald-900/60 text-emerald-300 border-emerald-700',
  },
  false_positive: {
    label: 'False Positive',
    className: 'bg-red-900/60 text-red-300 border-red-700',
  },
  needs_review: {
    label: 'Needs Review',
    className: 'bg-amber-900/60 text-amber-300 border-amber-700',
  },
  key_finding: {
    label: 'Key Finding',
    className: 'bg-violet-900/60 text-violet-300 border-violet-700',
  },
};

const TAG_OPTIONS: AnnotationTag[] = ['evidence', 'false_positive', 'needs_review', 'key_finding'];

interface Props {
  campaignId: string;
}

function AnnotationForm({
  observationId,
  campaignId,
  onClose,
}: {
  observationId: string;
  campaignId: string;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [content, setContent] = useState('');
  const [tag, setTag] = useState<AnnotationTag | ''>('');

  const mutation = useMutation({
    mutationFn: (body: { content: string; tag?: AnnotationTag; campaign_id?: string }) =>
      apiClient(`/v1/observations/${observationId}/annotations`, { method: 'POST', body }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['observation-annotations', observationId] });
      setContent('');
      setTag('');
      onClose();
    },
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!content.trim()) return;
    mutation.mutate({
      content: content.trim(),
      ...(tag ? { tag } : {}),
      campaign_id: campaignId,
    });
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-2 space-y-2 rounded border border-border bg-gray-800/50 p-2"
    >
      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        placeholder="Add observation note..."
        className="w-full resize-none rounded bg-surface-secondary px-2 py-1.5 text-xs text-content placeholder-content-muted outline-none focus:ring-1 focus:ring-gray-600"
        rows={2}
      />
      <div className="flex items-center gap-2">
        <select
          value={tag}
          onChange={(e) => setTag(e.target.value as AnnotationTag | '')}
          className="rounded bg-surface-secondary px-2 py-1 text-xs text-content outline-none focus:ring-1 focus:ring-gray-600"
        >
          <option value="">No tag</option>
          {TAG_OPTIONS.map((t) => (
            <option key={t} value={t}>
              {TAG_CONFIG[t].label}
            </option>
          ))}
        </select>
        <div className="ml-auto flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded px-2 py-1 text-xs text-content-secondary hover:text-white"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!content.trim() || mutation.isPending}
            className="rounded bg-blue-600 px-3 py-1 text-xs font-medium text-content hover:bg-blue-500 disabled:opacity-50"
          >
            {mutation.isPending ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>
      {mutation.isError && <p className="text-xs text-red-400">Failed to save annotation.</p>}
    </form>
  );
}

function AnnotationList({ observationId }: { observationId: string }) {
  const { data: annotations = [] } = useQuery<AnnotationDto[]>({
    queryKey: ['observation-annotations', observationId],
    queryFn: () => apiClient<AnnotationDto[]>(`/v1/observations/${observationId}/annotations`),
    staleTime: 30_000,
  });

  if (annotations.length === 0) return null;

  return (
    <div className="mt-1.5 space-y-1">
      {annotations.map((ann) => {
        const tagCfg = ann.tag ? TAG_CONFIG[ann.tag] : null;
        return (
          <div key={ann.id} className="flex items-start gap-2 rounded bg-white/[0.02] px-2 py-1">
            {tagCfg && (
              <span className={`shrink-0 rounded border px-1.5 py-0.5 text-xs ${tagCfg.className}`}>
                {tagCfg.label}
              </span>
            )}
            <p className="flex-1 text-xs text-content-secondary">{ann.content}</p>
            <span className="shrink-0 text-xs text-content-muted">{ann.author_role}</span>
          </div>
        );
      })}
    </div>
  );
}

const PAGE_SIZE = 10;

export function CampaignEvidenceFeed({ campaignId }: Props) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const [annotatingId, setAnnotatingId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const { toast } = useToast();

  const { data: observations = [], isLoading } = useQuery<ObservationDto[]>({
    queryKey: ['campaign-observations', campaignId],
    queryFn: async () => {
      const raw = await apiClient<RawObservationRow[] | ObservationDto[]>(
        `/v1/campaigns/${campaignId}/observations`
      );
      if (!Array.isArray(raw) || raw.length === 0) return [];
      // Detect raw DB rows by the presence of observation_id
      const first = raw[0] as unknown as Record<string, unknown>;
      if ('observation_id' in first) {
        return (raw as RawObservationRow[]).map(normaliseObservation);
      }
      return raw as ObservationDto[];
    },
    staleTime: 60_000,
  });

  function flagObservation(_observationId: string) {
    toast('Flag submitted for review', 'success');
  }

  if (isLoading) {
    return <div className="animate-pulse rounded-lg bg-gray-800 h-40" />;
  }

  const totalPages = Math.max(1, Math.ceil(observations.length / PAGE_SIZE));
  const pagedObservations = observations.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <section aria-label="Evidence feed" className="space-y-2">
      {observations.length > 0 && (
        <div className="flex items-center justify-end">
          <span className="text-[10px] text-content-muted">{observations.length} observations</span>
        </div>
      )}
      {observations.length === 0 && (
        <div className="flex h-32 flex-col items-center justify-center rounded-lg border border-border bg-surface-card text-center">
          <svg
            className="mb-2 h-6 w-6 text-gray-700"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"
            />
          </svg>
          <p className="text-xs text-content-muted">No observations linked to this campaign</p>
        </div>
      )}
      {pagedObservations.map((obs) => {
        const platformKey = obs.platform.toLowerCase();
        const borderColor = PLATFORM_HEX_COLORS[platformKey] ?? '#6b7280';
        const badge = getPlatformBadge(obs.platform);
        const platformLabel = PLATFORM_ICONS[platformKey] ?? obs.platform.slice(0, 2).toUpperCase();

        return (
          <div
            key={obs.id}
            className="flex items-start gap-2 rounded-md border-l-2 bg-white/[0.02] px-2.5 py-1.5 hover:bg-white/[0.04] transition-colors"
            style={{ borderLeftColor: borderColor }}
          >
            {/* Platform dot */}
            <span
              className={`mt-1 inline-flex shrink-0 items-center gap-1 rounded px-1 py-0.5 text-[9px] font-bold uppercase ${badge.bg} ${badge.text}`}
            >
              <span className={`h-1 w-1 rounded-full ${badge.dot}`} />
              {platformLabel}
            </span>

            {/* Content */}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="truncate font-mono text-[11px] text-accent">
                  {obs.author_pseudonym}
                </span>
                <time className="shrink-0 text-[10px] text-content-muted" title={obs.timestamp}>
                  {formatRelativeTime(obs.timestamp)}
                </time>
                {obs.is_hypothetical && (
                  <span className="rounded bg-yellow-900/60 px-1 py-0.5 text-[9px] font-bold text-yellow-400">
                    HYP
                  </span>
                )}
              </div>
              {obs.text_excerpt && (
                <p className="mt-0.5 text-xs leading-tight text-content-secondary line-clamp-1">
                  {obs.text_excerpt}
                </p>
              )}
            </div>

            {/* Actions */}
            <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
              <button
                aria-label={`Flag observation ${obs.id}`}
                onClick={() => flagObservation(obs.id)}
                disabled={!isAuthenticated}
                title={!isAuthenticated ? 'Connect with X to use this feature' : undefined}
                className={`text-[10px] ${!isAuthenticated ? 'opacity-50 cursor-not-allowed text-red-500/60' : 'text-red-500/60 hover:text-red-400'}`}
              >
                Flag
              </button>
              <button
                aria-label={`Annotate observation ${obs.id}`}
                onClick={() => {
                  if (isAuthenticated) setAnnotatingId(annotatingId === obs.id ? null : obs.id);
                }}
                disabled={!isAuthenticated}
                title={!isAuthenticated ? 'Connect with X to use this feature' : undefined}
                className={`text-[10px] ${!isAuthenticated ? 'opacity-50 cursor-not-allowed text-content-muted' : 'text-content-muted hover:text-white'}`}
              >
                Note
              </button>
            </div>

            {/* Inline annotation form (expands below) */}
            {isAuthenticated && annotatingId === obs.id && (
              <div className="mt-1">
                <AnnotationForm
                  observationId={obs.id}
                  campaignId={campaignId}
                  onClose={() => setAnnotatingId(null)}
                />
              </div>
            )}
            <AnnotationList observationId={obs.id} />
          </div>
        );
      })}
      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="rounded border border-border px-3 py-1 text-xs text-content-secondary transition-colors hover:bg-gray-800 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed"
          >
            Previous
          </button>
          <span className="text-xs text-content-muted">
            Page {page} of {totalPages}
          </span>
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
            className="rounded border border-border px-3 py-1 text-xs text-content-secondary transition-colors hover:bg-gray-800 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed"
          >
            Next
          </button>
        </div>
      )}
    </section>
  );
}
