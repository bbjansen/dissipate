import type { WorkspaceProfile } from './hooks/use-workspaces';

export function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

export function panelCount(workspace: WorkspaceProfile): number {
  const ld = workspace.layout_data;
  if (!ld) return 0;
  if (ld.panels && typeof ld.panels === 'object') {
    if (Array.isArray(ld.panels)) return ld.panels.length;
    return Object.keys(ld.panels).length;
  }
  const dv = ld.dockview as { panels?: unknown } | undefined;
  if (dv?.panels) {
    if (Array.isArray(dv.panels)) return dv.panels.length;
    return Object.keys(dv.panels as Record<string, unknown>).length;
  }
  return 0;
}

export function layoutLabel(workspace: WorkspaceProfile): string {
  const count = panelCount(workspace);
  if (count > 0) return `${count}-panel`;
  return workspace.layout_type ?? 'custom';
}

export const PAGE_COLORS: Record<string, { label: string; color: string; bg: string }> = {
  home: { label: 'Home', color: 'text-cyan-400', bg: 'bg-cyan-500/10' },
  campaigns: { label: 'Campaigns', color: 'text-blue-400', bg: 'bg-blue-500/10' },
  accounts: { label: 'Accounts', color: 'text-emerald-400', bg: 'bg-emerald-500/10' },
  network: { label: 'Network', color: 'text-purple-400', bg: 'bg-purple-500/10' },
  entities: { label: 'Entities', color: 'text-amber-400', bg: 'bg-amber-500/10' },
  alerts: { label: 'Alerts', color: 'text-red-400', bg: 'bg-red-500/10' },
  audit: { label: 'Audit', color: 'text-orange-400', bg: 'bg-orange-500/10' },
  activity: { label: 'Activity', color: 'text-indigo-400', bg: 'bg-indigo-500/10' },
};
