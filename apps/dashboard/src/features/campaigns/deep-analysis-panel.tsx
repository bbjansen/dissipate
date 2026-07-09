'use client';

import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/shared/api/api.client';
import { formatRelativeTime } from './campaign.types';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

// Mirrors the API's `PublicAnalysis` projection returned by
// GET /v1/campaigns/analysis/recent (see campaign-analysis.repository.ts +
// campaign-analysis.entity.ts). Field names/types match the server exactly —
// `confidence_level` is a string label ('low'|'medium'|'high'), tactics and
// techniques are one combined `tactics_techniques` array, and `campaign_id`
// and `narrative_summary` are nullable.
interface AnalysisResult {
  analysis_id: string;
  campaign_id: string | null;
  narrative_summary: string | null;
  confidence_level: string;
  tactics_techniques: string[];
  recommended_actions: string[];
  model_used: string;
  created_at: string;
}

interface AnalysisResponse {
  items: AnalysisResult[];
  next_cursor: string | null;
}

// ---------------------------------------------------------------------------
// Confidence badge
// ---------------------------------------------------------------------------

const CONFIDENCE_STYLES: Record<string, { bg: string; text: string; ring: string; label: string }> =
  {
    high: { bg: 'bg-red-500/10', text: 'text-red-400', ring: 'ring-red-500/20', label: 'High' },
    medium: {
      bg: 'bg-amber-500/10',
      text: 'text-amber-400',
      ring: 'ring-amber-500/20',
      label: 'Medium',
    },
    low: { bg: 'bg-green-500/10', text: 'text-green-400', ring: 'ring-green-500/20', label: 'Low' },
  };

function ConfidenceBadge({ level }: { level: string }) {
  const style = CONFIDENCE_STYLES[level] ?? CONFIDENCE_STYLES['low']!;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium ring-1 ${style.bg} ${style.text} ${style.ring}`}
    >
      {style.label}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Single analysis card
// ---------------------------------------------------------------------------

function AnalysisCard({ analysis }: { analysis: AnalysisResult }) {
  const tags = analysis.tactics_techniques ?? [];
  const actions = analysis.recommended_actions ?? [];

  return (
    <article className="rounded-lg border border-border bg-tint p-4 space-y-3 transition-colors hover:bg-tint-hover">
      {/* Header: campaign + confidence + timestamp */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-medium text-content">
            {analysis.campaign_id ?? 'Unlinked analysis'}
          </h3>
          <p className="mt-0.5 text-[10px] text-content-muted">
            {formatRelativeTime(analysis.created_at)}
          </p>
        </div>
        <ConfidenceBadge level={analysis.confidence_level} />
      </div>

      {/* Narrative summary */}
      <p className="text-xs leading-relaxed text-content-secondary">
        {analysis.narrative_summary ?? 'No narrative summary available.'}
      </p>

      {/* Tactics / techniques tags */}
      {tags.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {tags.map((tag) => (
            <span
              key={tag}
              className="rounded-md bg-cyan-500/10 px-2 py-0.5 text-[10px] font-medium text-accent ring-1 ring-cyan-500/20"
            >
              {tag.replace(/_/g, ' ')}
            </span>
          ))}
        </div>
      )}

      {/* Recommended actions */}
      {actions.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[10px] font-medium uppercase tracking-wider text-content-muted">
            Recommended actions
          </p>
          <ul className="space-y-1 pl-3.5">
            {actions.map((action, i) => (
              <li key={i} className="relative text-xs text-content-secondary">
                <span className="absolute -left-3 top-0.5 text-accent">&#8226;</span>
                {action}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Footer: model info */}
      <div className="flex items-center justify-end border-t border-border pt-2">
        <span className="rounded bg-surface-subtle px-1.5 py-0.5 text-[9px] font-mono text-content-muted">
          {analysis.model_used}
        </span>
      </div>
    </article>
  );
}

// ---------------------------------------------------------------------------
// Main panel
// ---------------------------------------------------------------------------

export function DeepAnalysisPanel() {
  const { data, isLoading, isError } = useQuery<AnalysisResult[]>({
    queryKey: ['campaigns-deep-analysis'],
    queryFn: async () => {
      const res = await apiClient<AnalysisResponse>('/v1/campaigns/analysis/recent');
      return res.items ?? [];
    },
    staleTime: 60_000,
  });

  // Loading state
  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="flex items-center gap-3 text-xs text-content-muted">
          <svg className="h-5 w-5 animate-spin text-accent" fill="none" viewBox="0 0 24 24">
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
            />
          </svg>
          Loading deep analysis results...
        </div>
      </div>
    );
  }

  // Error state
  if (isError) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8 text-center">
        <p className="text-sm font-medium text-content">Unable to load analysis data</p>
        <p className="mt-1 text-xs text-content-secondary">
          There was a problem fetching recent analysis results.
        </p>
      </div>
    );
  }

  // Empty state
  if (!data || data.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8 text-center">
        <svg
          className="h-8 w-8 text-content-muted"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M9.75 3.104v5.714a2.25 2.25 0 01-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 014.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082M19.8 15.3l-1.57.393A9.065 9.065 0 0112 15a9.065 9.065 0 00-6.23.693L5 14.5m14.8.8l1.402 1.402c1.232 1.232.65 3.318-1.067 3.611A48.309 48.309 0 0112 21c-2.773 0-5.491-.235-8.135-.687-1.718-.293-2.3-2.379-1.067-3.61L5 14.5"
          />
        </svg>
        <p className="mt-2 text-xs font-medium text-content-secondary">No analysis results yet</p>
        <p className="mt-1 text-[10px] text-content-muted">
          Deep analysis results will appear here as campaigns are processed by the LLM pipeline.
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col gap-3 p-2">
      {/* Header bar */}
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-medium uppercase tracking-wider text-content-muted">
          Recent analyses
        </span>
        <span className="rounded-full bg-surface-subtle px-2 py-0.5 text-[10px] font-medium text-content-secondary">
          {data.length} result{data.length !== 1 ? 's' : ''}
        </span>
      </div>

      {/* Scrollable card list */}
      <div className="flex-1 space-y-3 overflow-y-auto">
        {data.map((analysis) => (
          <AnalysisCard key={analysis.analysis_id} analysis={analysis} />
        ))}
      </div>
    </div>
  );
}
