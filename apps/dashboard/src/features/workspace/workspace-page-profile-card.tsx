'use client';

import type { LayoutProfile } from '@/shared/hooks/use-layout-profiles.hook';
import { formatDate, PAGE_COLORS } from './workspace-browser.util';

interface WorkspacePageProfileCardProps {
  profile: LayoutProfile;
}

export function WorkspacePageProfileCard({ profile }: WorkspacePageProfileCardProps) {
  const meta = PAGE_COLORS[profile.page] ?? {
    label: profile.page,
    color: 'text-content-secondary',
    bg: 'bg-gray-500/10',
  };
  return (
    <div className="flex items-center gap-3 rounded-lg bg-white/[0.02] px-3 py-2.5 transition-colors hover:bg-white/[0.04]">
      <span
        className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${meta.bg} ${meta.color}`}
      >
        {meta.label.slice(0, 3)}
      </span>
      <div className="flex-1 min-w-0">
        <span className="text-xs font-medium text-content truncate block">{profile.name}</span>
        <span className="text-[10px] text-content-muted font-mono">
          {profile.is_default ? 'Active' : profile.is_shared ? 'Shared' : 'Saved'} &middot;{' '}
          {formatDate(profile.created_at)}
        </span>
      </div>
      {profile.is_shared && (
        <svg
          className="h-3 w-3 text-content-muted shrink-0"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M7.217 10.907a2.25 2.25 0 100 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186l9.566-5.314m-9.566 7.5l9.566 5.314m0 0a2.25 2.25 0 103.935 2.186 2.25 2.25 0 00-3.935-2.186zm0-12.814a2.25 2.25 0 103.933-2.185 2.25 2.25 0 00-3.933 2.185z"
          />
        </svg>
      )}
    </div>
  );
}
