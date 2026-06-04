'use client';

import { useDeleteInvestigation } from '../hooks/use-investigations';
import { useInvestigationListFilters } from '../context/investigation-list-filter-context';
import { InvestigationCard } from './investigation-card';
import { PanelShell } from '@/shared/components/dockview-workspace';
import { LoadingSkeleton } from '@/shared/components/loading-skeleton';

export function InvestigationListPanel() {
  const { investigations, allInvestigations, isLoading, resetFilters } =
    useInvestigationListFilters();
  const deleteMutation = useDeleteInvestigation();

  if (isLoading) {
    return (
      <PanelShell>
        <LoadingSkeleton count={4} className="h-24" />
      </PanelShell>
    );
  }

  // Truly empty — no investigations at all
  if (allInvestigations.length === 0) {
    return (
      <PanelShell>
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-white/[0.06] px-8 py-16 text-center">
          <div className="mb-4 rounded-full bg-gray-800/50 p-5">
            <svg
              className="h-10 w-10 text-content-muted"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z"
              />
            </svg>
          </div>
          <p className="text-xs font-medium text-content">No investigations yet</p>
          <p className="mt-2 max-w-sm text-xs text-content-muted">
            Create your first investigation to start collecting evidence, linking accounts,
            campaigns, and observations into structured cases.
          </p>
        </div>
      </PanelShell>
    );
  }

  // Filtered to zero results
  if (investigations.length === 0) {
    return (
      <PanelShell>
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-white/[0.06] px-8 py-12 text-center">
          <svg
            className="h-8 w-8 text-gray-700 mb-3"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 3c2.755 0 5.455.232 8.083.678.533.09.917.556.917 1.096v1.044a2.25 2.25 0 01-.659 1.591l-5.432 5.432a2.25 2.25 0 00-.659 1.591v2.927a2.25 2.25 0 01-1.244 2.013L9.75 21v-6.568a2.25 2.25 0 00-.659-1.591L3.659 7.409A2.25 2.25 0 013 5.818V4.774c0-.54.384-1.006.917-1.096A48.32 48.32 0 0112 3z"
            />
          </svg>
          <p className="text-xs font-medium text-content">No matching investigations</p>
          <p className="mt-1 text-xs text-content-muted">
            Try adjusting your filters or search terms.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-3 text-xs text-cyan-400 transition-colors hover:text-cyan-300"
          >
            Clear all filters
          </button>
        </div>
      </PanelShell>
    );
  }

  return (
    <PanelShell>
      {deleteMutation.isError && (
        <div className="mb-3 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-400">
          Failed to delete investigation. Please try again.
        </div>
      )}
      <div className="space-y-3">
        {investigations.map((inv) => (
          <InvestigationCard
            key={inv.investigation_id}
            inv={inv}
            onDelete={(id) => deleteMutation.mutate(id)}
          />
        ))}
      </div>
    </PanelShell>
  );
}
