'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */

import { useCallback } from 'react';
import { DockviewWorkspace, type WorkspaceConfig } from '@/shared/components/dockview-workspace';
import { accountPanelComponents } from './panels';
import {
  ACCOUNTS_PANELS,
  ACCOUNTS_PRESETS,
  ACCOUNTS_DEFAULT_PRESET,
  buildAccountsPreset,
  guestPanels,
} from './accounts.workspace';
import { useAccountFilters } from './account-filter-context';
import { exportToCsv } from '@/shared/utils/export';

const config: WorkspaceConfig = {
  pageId: 'accounts',
  title: 'Account Explorer',
  subtitle: 'Monitor and investigate detected accounts across platforms',
  components: accountPanelComponents as any,
  panels: ACCOUNTS_PANELS,
  presets: ACCOUNTS_PRESETS,
  buildPreset: buildAccountsPreset,
  defaultPreset: ACCOUNTS_DEFAULT_PRESET,
};

function AccountStatsBadges() {
  const { accounts, totalAccounts, isLoading } = useAccountFilters();
  if (isLoading) return null;

  return (
    <>
      <div className="rounded bg-surface-card px-2 py-0.5 text-center">
        <span className="font-mono tabular-nums text-xs font-bold text-content">
          {totalAccounts.toLocaleString()}
        </span>
        <span className="ml-1 text-[9px] uppercase tracking-wider text-content-muted">total</span>
      </div>
      <div className="rounded bg-surface-card px-2 py-0.5 text-center">
        <span className="font-mono tabular-nums text-xs font-bold text-accent">
          {accounts.length}
        </span>
        <span className="ml-1 text-[9px] uppercase tracking-wider text-content-muted">showing</span>
      </div>
    </>
  );
}

function AccountActionButtons() {
  const { accounts, isLoading } = useAccountFilters();

  const handleExport = useCallback(() => {
    const headers = [
      'Pseudonym',
      'Platform',
      'Automation Score',
      'Coordination Score',
      'Bot Score',
      'Observations',
      'First Seen',
      'Last Seen',
    ];
    const rows = accounts.map((a: any) => [
      a.pseudonym ?? a.platform_author_id,
      a.platform,
      a.automation_score,
      a.coordination_score,
      a.bot_score,
      a.observation_count,
      a.first_seen_at,
      a.last_seen_at,
    ]);
    exportToCsv('accounts.csv', headers, rows);
  }, [accounts]);

  if (isLoading || accounts.length === 0) return null;

  return (
    <button
      onClick={handleExport}
      className="flex items-center gap-1 rounded border border-border bg-gray-800/60 px-2 py-0.5 text-[10px] font-medium text-content transition-colors hover:border-gray-600 hover:bg-gray-700 hover:text-white"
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

export function AccountsPageInner() {
  return (
    <DockviewWorkspace
      config={config}
      stats={<AccountStatsBadges />}
      actions={<AccountActionButtons />}
      guestPanels={guestPanels}
    />
  );
}
