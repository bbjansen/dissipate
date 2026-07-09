'use client';

// Layout Profiles — saved panel layouts across all pages. Read-only reference
// list backed by the global layout-profiles hook (react-query → /layout-profiles).

import { PanelShellBasic } from '@/shared/components/panel-shell';
import { LucideIcon } from '@/shared/components/lucide-icon';
import { useGlobalProfiles } from '@/features/workspace/use-global-profiles.hook';
import { formatPlatform } from '@/shared/enrichment/enrichment-labels';
import { NativePanelEmptyState as EmptyState } from './native-panel-empty-state';

export function LayoutProfilesPanel() {
  const { grouped, isLoading, count } = useGlobalProfiles();

  if (isLoading) {
    return (
      <PanelShellBasic>
        <EmptyState icon="loader" message="Loading layout profiles..." />
      </PanelShellBasic>
    );
  }

  if (count === 0) {
    return (
      <PanelShellBasic>
        <EmptyState
          icon="layout-grid"
          message="No saved layout profiles. Save a layout from any workspace to reuse it here."
        />
      </PanelShellBasic>
    );
  }

  return (
    <PanelShellBasic>
      <div className="flex flex-col gap-3">
        {Object.entries(grouped).map(([page, profiles]) => (
          <div key={page}>
            <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-content-muted">
              {formatPlatform(page.replace(/^\//, '')) || page}
            </p>
            <ul className="flex flex-col gap-1">
              {profiles.map((profile) => (
                <li
                  key={profile.id}
                  className="flex items-center gap-2 rounded-lg border border-border/60 bg-white/[0.02] px-3 py-1.5"
                >
                  <LucideIcon name="layout-grid" className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                  <span className="min-w-0 flex-1 truncate text-xs text-content">
                    {profile.name}
                  </span>
                  {profile.is_default && (
                    <span className="shrink-0 rounded-full bg-cyan-500/15 px-1.5 py-0.5 text-[9px] font-medium text-cyan-400 ring-1 ring-cyan-500/20">
                      Default
                    </span>
                  )}
                  {profile.is_shared && (
                    <span className="shrink-0 rounded-full bg-purple-500/15 px-1.5 py-0.5 text-[9px] font-medium text-purple-400 ring-1 ring-purple-500/20">
                      Shared
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </PanelShellBasic>
  );
}
