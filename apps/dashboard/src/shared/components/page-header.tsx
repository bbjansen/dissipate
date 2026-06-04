'use client';

import Link from 'next/link';

/**
 * Unified page header for non-dockview pages (reports, audit, settings, workspace, activity).
 * Matches the DockviewWorkspace header bar visually so all pages look consistent.
 */

interface Props {
  title: string;
  subtitle?: string;
  backHref?: string;
  stats?: React.ReactNode;
  actions?: React.ReactNode;
}

export function PageHeader({ title, subtitle, backHref, stats, actions }: Props) {
  return (
    <div className="flex items-center border-b border-border px-4 py-2 gap-3">
      {/* Left: back + title */}
      <div className="flex items-center gap-2 min-w-0">
        {backHref && (
          <Link
            href={backHref}
            className="rounded p-0.5 text-content-muted transition-colors hover:bg-surface-card-hover hover:text-content"
          >
            <svg
              className="h-3.5 w-3.5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18"
              />
            </svg>
          </Link>
        )}
        <span className="text-xs font-semibold text-content uppercase tracking-wide truncate">
          {title}
        </span>
        {subtitle && (
          <span className="hidden lg:block text-[10px] text-content-muted font-mono truncate">
            {subtitle}
          </span>
        )}
      </div>

      {/* Center: stats */}
      {stats && <div className="flex items-center gap-2 mx-auto">{stats}</div>}

      {/* Right: actions */}
      {actions && <div className="flex items-center gap-1.5 ml-auto shrink-0">{actions}</div>}
    </div>
  );
}
