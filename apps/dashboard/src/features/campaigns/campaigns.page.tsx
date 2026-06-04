'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */

import { useCallback } from 'react';
import { DockviewWorkspace, type WorkspaceConfig } from '@/shared/components/dockview-workspace';
import { campaignPanelComponents } from './panels';
import {
  CAMPAIGNS_PANELS,
  CAMPAIGNS_PRESETS,
  CAMPAIGNS_DEFAULT_PRESET,
  buildCampaignsPreset,
  guestPanels,
} from './campaigns.workspace';
import { useCampaignFilters } from './campaign-filter-context';
import { exportToCsv } from '@/shared/utils/export';
import { useToast } from '@/shared/components/toast-provider';

const config: WorkspaceConfig = {
  pageId: 'campaigns',
  title: 'Campaign Intelligence',
  subtitle: 'Active CIB operations and coordination patterns',
  components: campaignPanelComponents as any,
  panels: CAMPAIGNS_PANELS,
  presets: CAMPAIGNS_PRESETS,
  buildPreset: buildCampaignsPreset,
  defaultPreset: CAMPAIGNS_DEFAULT_PRESET,
};

// ---------------------------------------------------------------------------
// Header widgets (reactive — use filter context)
// ---------------------------------------------------------------------------

function CampaignStatsBadges() {
  const { data, isLoading } = useCampaignFilters();
  if (isLoading || data.length === 0) return null;

  return (
    <>
      <div className="rounded bg-surface-card px-2 py-0.5 text-center">
        <span className="font-mono tabular-nums text-xs font-bold text-content">{data.length}</span>
        <span className="ml-1 text-[9px] uppercase tracking-wider text-content-muted">
          campaign{data.length !== 1 ? 's' : ''}
        </span>
      </div>
      <div className="flex items-center gap-3 text-xs text-content-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-red-500" />
          High
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-amber-500" />
          Med
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-green-500" />
          Low
        </span>
      </div>
    </>
  );
}

function CampaignActionButtons() {
  const { data, isLoading } = useCampaignFilters();
  const { toast } = useToast();

  const handleExport = useCallback(() => {
    const headers = [
      'Name',
      'Slug',
      'Status',
      'Coordination Score',
      'Platforms',
      'Accounts',
      'Observations',
      'First Activity',
      'Last Activity',
    ];
    const rows = data.map((c) => [
      c.name ?? '',
      c.slug,
      c.status,
      c.coordination_score,
      c.platforms.join('; '),
      c.account_count,
      c.observation_count ?? '',
      c.first_activity_at,
      c.last_activity_at,
    ]);
    exportToCsv('campaigns.csv', headers, rows);
    toast('CSV exported', 'success');
  }, [data, toast]);

  if (isLoading || data.length === 0) return null;

  return (
    <button
      onClick={handleExport}
      className="flex items-center gap-1.5 rounded border border-border bg-gray-800/60 px-2 py-0.5 text-[10px] font-medium text-content transition-colors hover:border-gray-600 hover:bg-gray-700 hover:text-white"
    >
      <svg
        className="h-3 w-3"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={2}
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3"
        />
      </svg>
      Export
    </button>
  );
}

// ---------------------------------------------------------------------------
// Page inner
// ---------------------------------------------------------------------------

export function CampaignsPageInner() {
  return (
    <DockviewWorkspace
      config={config}
      stats={<CampaignStatsBadges />}
      actions={<CampaignActionButtons />}
      guestPanels={guestPanels}
    />
  );
}
