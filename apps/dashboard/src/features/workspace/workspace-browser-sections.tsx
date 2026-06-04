'use client';

import type { LayoutProfile } from '@/shared/hooks/use-layout-profiles.hook';
import type { WorkspaceProfile } from './hooks/use-workspaces';
import { WorkspaceDashboardCard } from './workspace-dashboard-card';
import { WorkspacePageProfileCard } from './workspace-page-profile-card';
import { PAGE_COLORS } from './workspace-browser.util';

interface CustomDashboardsSectionProps {
  workspaces: WorkspaceProfile[];
  deletingId: string | null;
  onOpen: (ws: WorkspaceProfile) => void;
  onRequestDelete: (ws: WorkspaceProfile) => void;
}

export function CustomDashboardsSection({
  workspaces,
  deletingId,
  onOpen,
  onRequestDelete,
}: CustomDashboardsSectionProps) {
  if (workspaces.length === 0) return null;
  return (
    <section>
      <h2 className="mb-3 text-[10px] font-semibold uppercase tracking-wider text-content-muted">
        Custom Dashboards
        <span className="ml-1.5 text-content-muted">({workspaces.length})</span>
      </h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {workspaces.map((ws) => (
          <WorkspaceDashboardCard
            key={ws.id}
            workspace={ws}
            onOpen={() => onOpen(ws)}
            onDelete={() => onRequestDelete(ws)}
            isDeleting={deletingId === ws.id}
          />
        ))}
      </div>
    </section>
  );
}

interface PageProfilesSectionProps {
  globalProfiles: Record<string, LayoutProfile[]>;
  count: number;
}

export function PageProfilesSection({ globalProfiles, count }: PageProfilesSectionProps) {
  if (count === 0) return null;
  return (
    <section>
      <h2 className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-content-muted">
        Page Profiles
        <span className="ml-1.5 text-content-muted">({count})</span>
      </h2>
      <p className="mb-3 text-[10px] text-content-muted">
        Saved layout profiles from other pages across the platform.
      </p>
      <div className="space-y-4">
        {Object.entries(globalProfiles)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([page, profiles]) => {
            const meta = PAGE_COLORS[page] ?? {
              label: page,
              color: 'text-content-secondary',
              bg: 'bg-gray-500/10',
            };
            return (
              <div key={page}>
                <h3
                  className={`mb-1.5 text-[10px] font-medium uppercase tracking-wider ${meta.color}`}
                >
                  {meta.label}
                  <span className="ml-1 text-content-muted">({profiles.length})</span>
                </h3>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {profiles.map((p) => (
                    <WorkspacePageProfileCard key={p.id} profile={p} />
                  ))}
                </div>
              </div>
            );
          })}
      </div>
    </section>
  );
}
