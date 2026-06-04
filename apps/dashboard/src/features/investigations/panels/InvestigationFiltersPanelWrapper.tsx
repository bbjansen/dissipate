'use client';

import { useOptionalContext } from '@/shared/hooks/useOptionalContext';
import { InvestigationListFilterContext } from '../context/InvestigationListFilterContext';
import { InvestigationFiltersPanel } from '../components/InvestigationFiltersPanel';
import { PanelShellBasic } from '@/shared/components/PanelShell';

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
