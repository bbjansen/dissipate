'use client';

import { useOptionalContext } from '@/shared/hooks/useOptionalContext';
import { CampaignFilterContext } from '../CampaignFilterContext';
import { CampaignListFilters } from '../CampaignListFilters';
import { PanelShellBasic } from '@/shared/components/PanelShell';

export function CampaignFiltersPanel() {
  const ctx = useOptionalContext(CampaignFilterContext);

  if (!ctx) {
    return (
      <PanelShellBasic>
        <div className="flex h-full flex-col items-center justify-center gap-2 text-content-muted">
          <p className="text-xs">Use the Campaigns page for full filter controls</p>
        </div>
      </PanelShellBasic>
    );
  }

  return (
    <PanelShellBasic>
      <CampaignListFilters />
    </PanelShellBasic>
  );
}
