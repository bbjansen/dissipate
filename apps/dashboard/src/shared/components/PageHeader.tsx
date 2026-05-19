'use client'

/**
 * Unified page header for non-dockview pages (reports, audit, settings, workspace, activity).
 * Matches the DockviewWorkspace header bar visually so all pages look consistent.
 */

interface Props {
  title: string
  subtitle?: string
  backHref?: string
  stats?: React.ReactNode
  actions?: React.ReactNode
}

export function PageHeader({ title, subtitle, backHref, stats, actions }: Props) {
  return (
    <div className="flex items-center border-b border-gray-800/40 px-4 py-2 gap-3">
      {/* Left: back + title */}
      <div className="flex items-center gap-2 min-w-0">
        {backHref && (
          <a
            href={backHref}
            className="rounded p-0.5 text-gray-500 transition-colors hover:bg-gray-800 hover:text-gray-300"
          >
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
            </svg>
          </a>
        )}
        <span className="text-xs font-semibold text-gray-300 uppercase tracking-wide truncate">
          {title}
        </span>
        {subtitle && (
          <span className="hidden lg:block text-[10px] text-gray-600 font-mono truncate">
            {subtitle}
          </span>
        )}
      </div>

      {/* Center: stats */}
      {stats && (
        <div className="flex items-center gap-2 mx-auto">
          {stats}
        </div>
      )}

      {/* Right: actions */}
      {actions && (
        <div className="flex items-center gap-1.5 ml-auto shrink-0">
          {actions}
        </div>
      )}
    </div>
  )
}
