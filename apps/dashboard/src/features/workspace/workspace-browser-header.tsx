'use client';

interface WorkspaceBrowserHeaderProps {
  count: number;
  onNewDashboard: () => void;
}

export function WorkspaceBrowserHeader({ count, onNewDashboard }: WorkspaceBrowserHeaderProps) {
  return (
    <div className="flex shrink-0 items-center justify-between border-b border-border/40 px-6 py-4">
      <div>
        <h1 className="text-sm font-semibold text-content uppercase tracking-wide">
          Custom Dashboards
        </h1>
        <p className="mt-0.5 text-xs text-content-muted">
          {count === 0
            ? 'Build custom investigation dashboards from any platform widget'
            : `${count} dashboard${count !== 1 ? 's' : ''}`}
        </p>
      </div>
      <button
        onClick={onNewDashboard}
        className="flex items-center gap-1.5 rounded-lg bg-cyan-500/10 px-4 py-2 text-xs font-medium text-cyan-400 transition-colors hover:bg-cyan-500/20"
      >
        <svg
          className="h-3.5 w-3.5"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
        </svg>
        New Dashboard
      </button>
    </div>
  );
}

export function WorkspaceBrowserLoadingState() {
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-border/40 px-6 py-4">
        <div>
          <div className="h-5 w-48 animate-pulse rounded bg-gray-800" />
          <div className="mt-1.5 h-3 w-80 animate-pulse rounded bg-gray-800/50" />
        </div>
        <div className="h-8 w-32 animate-pulse rounded-lg bg-gray-800" />
      </div>
      <div className="flex-1 overflow-auto p-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="h-44 animate-pulse rounded-xl border border-border/40 bg-white/[0.01]"
              style={{ animationDelay: `${i * 100}ms` }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
