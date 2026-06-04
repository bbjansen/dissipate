'use client';

import { useOptionalContext } from '@/shared/hooks/use-optional-context';
import { AccountFilterContext } from '../account-filter-context';
import { AccountFilters } from '../account-filters';
import { PanelShellBasic } from '@/shared/components/panel-shell';

export function AccountFiltersPanel() {
  const ctx = useOptionalContext(AccountFilterContext);

  if (!ctx) {
    return (
      <PanelShellBasic>
        <div className="flex h-full flex-col items-center justify-center gap-2 text-content-muted">
          <p className="text-xs">Use the Accounts page for full filter controls</p>
        </div>
      </PanelShellBasic>
    );
  }

  return (
    <PanelShellBasic>
      <AccountFilters
        minAutomation={ctx.minAutomation}
        minCoordination={ctx.minCoordination}
        platform={ctx.platform}
        sort={ctx.sort}
        order={ctx.order}
        search={ctx.search}
        onMinAutomationChange={ctx.setMinAutomation}
        onMinCoordinationChange={ctx.setMinCoordination}
        onPlatformChange={ctx.setPlatform}
        onSortChange={ctx.handleSortChange}
        onOrderChange={ctx.setOrder}
        onSearchChange={ctx.setSearch}
      />
    </PanelShellBasic>
  );
}
