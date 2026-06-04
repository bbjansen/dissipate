'use client';

import { useMemo } from 'react';
import { useInvestigationListFilters } from '../context/investigation-list-filter-context';
import { PanelShell } from '@/shared/components/dockview-workspace';
import { LoadingSkeleton } from '@/shared/components/loading-skeleton';

export function InvestigationStatsPanel() {
  const { allInvestigations, isLoading } = useInvestigationListFilters();

  const stats = useMemo(() => {
    const open = allInvestigations.filter((i) => i.status === 'open').length;
    const inProgress = allInvestigations.filter((i) => i.status === 'in_progress').length;
    const totalItems = allInvestigations.reduce((sum, i) => sum + i.item_count, 0);
    const totalNotes = allInvestigations.reduce((sum, i) => sum + i.note_count, 0);
    return { total: allInvestigations.length, open, inProgress, totalItems, totalNotes };
  }, [allInvestigations]);

  if (isLoading) {
    return (
      <PanelShell>
        <LoadingSkeleton count={1} className="h-12" />
      </PanelShell>
    );
  }

  if (allInvestigations.length === 0) {
    return (
      <PanelShell>
        <div className="flex items-center justify-center py-6 text-xs text-content-muted">
          No investigation data available
        </div>
      </PanelShell>
    );
  }

  const cells = [
    { label: 'Total', value: stats.total, color: 'text-content' },
    { label: 'Open', value: stats.open, color: 'text-cyan-400' },
    { label: 'In Progress', value: stats.inProgress, color: 'text-amber-400' },
    { label: 'Items', value: stats.totalItems, color: 'text-content' },
    { label: 'Notes', value: stats.totalNotes, color: 'text-content' },
  ];

  return (
    <PanelShell>
      <div className="flex items-center gap-1 rounded-lg bg-white/[0.02] px-1 py-1">
        {cells.map((cell) => (
          <div key={cell.label} className="flex flex-1 flex-col items-center gap-0.5 px-2 py-1.5">
            <span className={`font-mono tabular-nums text-xs font-bold ${cell.color}`}>
              {cell.value}
            </span>
            <span className="text-[9px] uppercase tracking-widest text-content-muted">
              {cell.label}
            </span>
          </div>
        ))}
      </div>
    </PanelShell>
  );
}
