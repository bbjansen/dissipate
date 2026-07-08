/* eslint-disable max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useState } from 'react';
import clsx from 'clsx';
import { useAccountObservations } from './hooks/use-accounts';
import { formatRelativeTime } from './account.types';
import { LoadingSkeleton } from '@/shared/components/loading-skeleton';

interface Props {
  accountId: string;
}

const OBS_TYPE_CONFIG: Record<string, { bg: string; text: string; dot: string; icon: string }> = {
  post: {
    bg: 'bg-blue-900/40',
    text: 'text-blue-300',
    dot: 'bg-blue-400',
    icon: 'M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z',
  },
  repost: {
    bg: 'bg-green-900/40',
    text: 'text-green-300',
    dot: 'bg-green-400',
    icon: 'M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15',
  },
  reply: {
    bg: 'bg-yellow-900/40',
    text: 'text-yellow-300',
    dot: 'bg-yellow-400',
    icon: 'M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6',
  },
  like: {
    bg: 'bg-pink-900/40',
    text: 'text-pink-300',
    dot: 'bg-pink-400',
    icon: 'M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z',
  },
  follow: {
    bg: 'bg-purple-900/40',
    text: 'text-purple-300',
    dot: 'bg-purple-400',
    icon: 'M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z',
  },
  mention: {
    bg: 'bg-cyan-900/40',
    text: 'text-cyan-300',
    dot: 'bg-cyan-400',
    icon: 'M16 12a4 4 0 10-8 0 4 4 0 008 0zm0 0v1.5a2.5 2.5 0 005 0V12a9 9 0 10-9 9m4.5-1.206a8.959 8.959 0 01-4.5 1.207',
  },
};

const DEFAULT_OBS_CONFIG = {
  bg: 'bg-gray-800/40',
  text: 'text-content',
  dot: 'bg-gray-500',
  icon: 'M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
};

export function AccountObservationTimeline({ accountId }: Props) {
  const { data, isLoading, isError, refetch } = useAccountObservations(accountId);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (isLoading) {
    return <LoadingSkeleton count={4} className="h-16" />;
  }

  if (isError) {
    return (
      <div className="text-center">
        <p className="text-xs text-red-400">Failed to load observations.</p>
        <button
          onClick={() => refetch()}
          className="mt-2 rounded-lg border border-border bg-gray-800 px-3 py-1 text-xs text-content transition-colors hover:border-gray-600 hover:bg-gray-700"
        >
          Retry
        </button>
      </div>
    );
  }

  const observations = data?.items ?? [];

  return (
    <div className="space-y-2">
      {observations.length === 0 ? (
        <p className="py-8 text-center text-xs text-content-muted">No observations recorded.</p>
      ) : (
        <div className="relative space-y-2">
          {/* Timeline line */}
          <div className="absolute left-[15px] top-0 bottom-0 w-px bg-gray-800" />

          {observations.map((obs) => {
            const config = OBS_TYPE_CONFIG[obs.obs_type] ?? DEFAULT_OBS_CONFIG;
            const isExpanded = expandedId === obs.observation_id;
            const hasContent = !!(obs.text_excerpt && obs.text_excerpt.length > 0);

            return (
              <div key={obs.observation_id} className="relative pl-9">
                {/* Timeline dot */}
                <div
                  className={clsx(
                    'absolute left-[11px] top-3 h-2.5 w-2.5 rounded-full ring-2 ring-gray-900',
                    config.dot
                  )}
                />

                <button
                  onClick={() => {
                    if (hasContent) setExpandedId(isExpanded ? null : obs.observation_id);
                  }}
                  className={clsx(
                    'w-full rounded-lg p-3 text-left transition-all',
                    isExpanded ? 'bg-white/[0.04]' : 'bg-white/[0.02] hover:bg-white/[0.04]',
                    hasContent && 'cursor-pointer',
                    !hasContent && 'cursor-default'
                  )}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={clsx(
                          'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium',
                          config.bg,
                          config.text
                        )}
                      >
                        <svg
                          className="h-3 w-3"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                          strokeWidth={2}
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" d={config.icon} />
                        </svg>
                        {obs.obs_type}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-3 text-[10px] text-content-muted">
                        {(obs.likes ?? 0) > 0 && (
                          <span className="flex items-center gap-0.5">
                            <svg
                              className="h-3 w-3 text-pink-500/60"
                              fill="currentColor"
                              viewBox="0 0 20 20"
                            >
                              <path
                                fillRule="evenodd"
                                d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z"
                                clipRule="evenodd"
                              />
                            </svg>
                            {(obs.likes ?? 0).toLocaleString()}
                          </span>
                        )}
                        {(obs.reposts ?? 0) > 0 && (
                          <span className="flex items-center gap-0.5">
                            <svg
                              className="h-3 w-3 text-green-500/60"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                              strokeWidth={2}
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                              />
                            </svg>
                            {(obs.reposts ?? 0).toLocaleString()}
                          </span>
                        )}
                        {(obs.replies ?? 0) > 0 && (
                          <span className="flex items-center gap-0.5">
                            <svg
                              className="h-3 w-3 text-blue-500/60"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                              strokeWidth={2}
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
                              />
                            </svg>
                            {(obs.replies ?? 0).toLocaleString()}
                          </span>
                        )}
                      </div>
                      <span className="whitespace-nowrap text-[10px] text-content-muted">
                        {formatRelativeTime(obs.observed_at)}
                      </span>
                      {hasContent && (
                        <svg
                          className={clsx(
                            'h-3 w-3 text-content-muted transition-transform',
                            isExpanded && 'rotate-180'
                          )}
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                          strokeWidth={2}
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                        </svg>
                      )}
                    </div>
                  </div>

                  {/* Content preview -- always visible as a single truncated line */}
                  {!isExpanded && hasContent && (
                    <p className="mt-1.5 line-clamp-1 text-xs text-content-muted">
                      {obs.text_excerpt}
                    </p>
                  )}

                  {/* Expanded content */}
                  {isExpanded && hasContent && (
                    <div className="mt-3 border-t border-border/50 pt-3">
                      <p className="text-xs leading-relaxed text-content">{obs.text_excerpt}</p>
                      <div className="mt-2 flex gap-4 text-xs text-content-muted">
                        <span>Likes: {(obs.likes ?? 0).toLocaleString()}</span>
                        <span>Reposts: {(obs.reposts ?? 0).toLocaleString()}</span>
                        <span>Replies: {(obs.replies ?? 0).toLocaleString()}</span>
                      </div>
                    </div>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
