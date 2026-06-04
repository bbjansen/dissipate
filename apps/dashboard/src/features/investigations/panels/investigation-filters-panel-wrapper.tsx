'use client';

import { useOptionalContext } from '@/shared/hooks/use-optional-context';
import { InvestigationListFilterContext } from '../context/investigation-list-filter-context';
import { InvestigationFiltersPanel } from '../components/investigation-filters-panel';
import { PanelShellBasic } from '@/shared/components/panel-shell';

export function InvestigationFiltersPanelWrapper() {
  const ctx = useOptionalContext(InvestigationListFilterContext);

  if (!ctx) {
    return (
      <PanelShellBasic>
        <div className="flex h-full flex-col items-center justify-center gap-2 text-content-muted">
          <p className="text-xs">Use the Investigations page for full filter controls</p>
        </div>
      </PanelShellBasic>
    );
  }

  return (
    <PanelShellBasic>
      <InvestigationFiltersPanel />
    </PanelShellBasic>
  );
}
