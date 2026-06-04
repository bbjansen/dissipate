/* eslint-disable max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { type ReactNode } from 'react';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ColumnDef<T> {
  key: string;
  header: string;
  sortable?: boolean;
  render: (row: T, index: number) => ReactNode;
  width?: string;
  align?: 'left' | 'center' | 'right';
}

export interface DataTableProps<T> {
  columns: ColumnDef<T>[];
  data: T[];
  keyExtractor: (row: T, index: number) => string;
  sort?: string;
  order?: 'asc' | 'desc';
  onSortChange?: (field: string) => void;
  page?: number;
  totalPages?: number;
  onPageChange?: (page: number) => void;
  onRowClick?: (row: T) => void;
}

// ---------------------------------------------------------------------------
// Score helpers
// ---------------------------------------------------------------------------

const SCORE_COLORS = [
  { threshold: 0.8, bg: 'bg-red-500', text: 'text-red-400', bar: '#ef4444' },
  { threshold: 0.6, bg: 'bg-orange-500', text: 'text-orange-400', bar: '#f97316' },
  { threshold: 0.4, bg: 'bg-amber-500', text: 'text-amber-400', bar: '#f59e0b' },
  { threshold: 0, bg: 'bg-cyan-500', text: 'text-cyan-400', bar: '#06b6d4' },
];

function scoreStyle(value: number) {
  return SCORE_COLORS.find((c) => value >= c.threshold) ?? SCORE_COLORS[SCORE_COLORS.length - 1];
}

// ---------------------------------------------------------------------------
// Cell render helpers (usable in column render functions)
// ---------------------------------------------------------------------------

export function CellScore({ value }: { value: number }) {
  const s = scoreStyle(value);
  const pct = Math.round(value * 100);
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-gray-800">
        <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: s.bar }} />
      </div>
      <span className={`font-mono text-[10px] font-bold tabular-nums ${s.text}`}>{pct}%</span>
    </div>
  );
}

export function CellBadge({
  children,
  color = 'bg-gray-800/50 text-content-secondary',
  dotColor,
}: {
  children: ReactNode;
  color?: string;
  dotColor?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${color}`}
    >
      {dotColor && (
        <span
          className="inline-block h-1.5 w-1.5 rounded-full"
          style={{ backgroundColor: dotColor }}
        />
      )}
      {children}
    </span>
  );
}

export function CellMono({ children }: { children: ReactNode }) {
  return <span className="font-mono text-xs tabular-nums text-content">{children}</span>;
}

export function CellMuted({ children }: { children: ReactNode }) {
  return <span className="text-xs text-content-muted">{children}</span>;
}

export function CellLink({ children, onClick }: { children: ReactNode; onClick?: () => void }) {
  return (
    <button
      onClick={onClick}
      className="font-mono text-xs text-cyan-400 transition-colors hover:text-cyan-300"
    >
      {children}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Sort indicator
// ---------------------------------------------------------------------------

function SortIcon({ active, order }: { active: boolean; order?: 'asc' | 'desc' }) {
  if (!active) {
    return (
      <svg
        className="ml-1 inline h-3 w-3 text-content-muted/40"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={2}
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M8.25 15L12 18.75 15.75 15m-7.5-6L12 5.25 15.75 9"
        />
      </svg>
    );
  }
  return order === 'asc' ? (
    <svg
      className="ml-1 inline h-3 w-3 text-accent"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={2}
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 15.75l7.5-7.5 7.5 7.5" />
    </svg>
  ) : (
    <svg
      className="ml-1 inline h-3 w-3 text-accent"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={2}
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Pagination
// ---------------------------------------------------------------------------

export function Pagination({
  page,
  totalPages,
  onChange,
}: {
  page: number;
  totalPages: number;
  onChange: (p: number) => void;
}) {
  if (totalPages <= 1) return null;

  const pages: (number | '...')[] = [];
  const maxVisible = 7;

  if (totalPages <= maxVisible) {
    for (let i = 1; i <= totalPages; i++) pages.push(i);
  } else {
    pages.push(1);
    if (page > 3) pages.push('...');
    const start = Math.max(2, page - 1);
    const end = Math.min(totalPages - 1, page + 1);
    for (let i = start; i <= end; i++) pages.push(i);
    if (page < totalPages - 2) pages.push('...');
    pages.push(totalPages);
  }

  return (
    <div className="flex items-center justify-center gap-1 border-t border-border px-4 py-3">
      <button
        onClick={() => onChange(page - 1)}
        disabled={page <= 1}
        className="rounded px-2 py-1 text-xs text-content-muted transition-colors hover:bg-white/[0.06] disabled:cursor-not-allowed disabled:opacity-30"
      >
        Prev
      </button>
      {pages.map((p, i) =>
        p === '...' ? (
          <span key={`ellipsis-${i}`} className="px-1 text-xs text-content-muted">
            ...
          </span>
        ) : (
          <button
            key={p}
            onClick={() => onChange(p)}
            className={`min-w-[28px] rounded px-2 py-1 text-xs font-mono tabular-nums transition-colors ${
              p === page
                ? 'bg-accent/15 font-semibold text-accent'
                : 'text-content-muted hover:bg-white/[0.06]'
            }`}
          >
            {p}
          </button>
        )
      )}
      <button
        onClick={() => onChange(page + 1)}
        disabled={page >= totalPages}
        className="rounded px-2 py-1 text-xs text-content-muted transition-colors hover:bg-white/[0.06] disabled:cursor-not-allowed disabled:opacity-30"
      >
        Next
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// DataTable
// ---------------------------------------------------------------------------

function alignClass(align?: string) {
  switch (align) {
    case 'center':
      return 'text-center';
    case 'right':
      return 'text-right';
    default:
      return 'text-left';
  }
}

export function DataTable<T>({
  columns,
  data,
  keyExtractor,
  sort,
  order,
  onSortChange,
  page,
  totalPages,
  onPageChange,
  onRowClick,
}: DataTableProps<T>) {
  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 z-10 border-b border-border bg-surface-card text-[9px] uppercase tracking-wider text-content-muted">
            <tr>
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={`px-4 py-3 font-medium ${col.width ?? ''} ${alignClass(col.align)} ${
                    col.sortable ? 'cursor-pointer select-none hover:text-content-secondary' : ''
                  }`}
                  onClick={col.sortable && onSortChange ? () => onSortChange(col.key) : undefined}
                >
                  {col.header}
                  {col.sortable && (
                    <SortIcon
                      active={sort === col.key}
                      order={sort === col.key ? order : undefined}
                    />
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border/40">
            {data.map((row, i) => (
              <tr
                key={keyExtractor(row, i)}
                className={`transition-colors hover:bg-white/[0.03] ${onRowClick ? 'cursor-pointer' : ''}`}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
              >
                {columns.map((col) => (
                  <td key={col.key} className={`px-4 py-2.5 ${alignClass(col.align)}`}>
                    {col.render(row, i)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {page != null && totalPages != null && onPageChange && (
        <Pagination page={page} totalPages={totalPages} onChange={onPageChange} />
      )}
    </div>
  );
}
