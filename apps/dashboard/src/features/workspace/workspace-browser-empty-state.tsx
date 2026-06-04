'use client';

interface WorkspaceBrowserEmptyStateProps {
  onCreateNew: () => void;
}

export function WorkspaceBrowserEmptyState({ onCreateNew }: WorkspaceBrowserEmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center">
      <div className="rounded-2xl bg-white/[0.02] p-6 border border-border/40">
        <svg
          className="mx-auto h-12 w-12 text-gray-700"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={0.75}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z"
          />
        </svg>
        <h3 className="mt-4 text-sm font-semibold text-content">
          Create your first custom dashboard
        </h3>
        <p className="mt-1.5 max-w-sm text-xs text-content-muted leading-relaxed">
          Compose any combination of widgets from across the platform into your own investigation
          workspace.
        </p>
        <button
          onClick={onCreateNew}
          className="mt-5 rounded-lg bg-cyan-500/10 px-5 py-2 text-xs font-medium text-cyan-400 transition-colors hover:bg-cyan-500/20"
        >
          New Dashboard
        </button>
      </div>
    </div>
  );
}
