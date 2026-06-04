'use client';

import { useRadarScanReport } from '../hooks/use-radar-rpc';

function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function formatDuration(ms: number): string {
  if (ms < 1_000) return `${ms}ms`;
  const seconds = Math.floor(ms / 1_000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${minutes}m ${remainingSeconds}s`;
}

function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffDays = Math.floor(diffMs / 86_400_000);

  if (diffDays === 0)
    return `Today ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  if (diffDays === 1)
    return `Yesterday ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function RadarScanHistoryPanel() {
  const { data: scans, isLoading, error } = useRadarScanReport();

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--accent-primary)] border-t-transparent" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 p-4">
        <svg
          className="h-8 w-8 text-[var(--accent-danger)]"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1.5}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z"
          />
        </svg>
        <p className="text-xs text-[var(--accent-danger)] text-center">
          Failed to load scan history
        </p>
        <p className="text-[10px] text-[var(--text-muted)] text-center">{error.message}</p>
      </div>
    );
  }

  const scanList = scans ?? [];

  if (scanList.length === 0) {
    return (
      <div className="h-full flex flex-col">
        <div className="flex items-center justify-between border-b border-[var(--border-primary)] px-3 py-2">
          <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-muted)]">
            Scan History
          </span>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center gap-2 p-4">
          <svg
            className="h-8 w-8 text-[var(--text-muted)]"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
            />
          </svg>
          <p className="text-xs text-[var(--text-muted)] text-center">No scans yet</p>
          <p className="text-[10px] text-[var(--text-muted)] text-center max-w-[200px]">
            Run your first scan to start building your network security history
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[var(--border-primary)] px-3 py-2 shrink-0">
        <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-muted)]">
          Scan History
        </span>
        <span className="inline-flex items-center rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 text-[10px] font-mono font-bold text-[var(--text-secondary)]">
          {formatCompact(scanList.length)}
        </span>
      </div>

      {/* Table header */}
      <div className="grid grid-cols-4 gap-2 px-3 py-1.5 border-b border-[var(--border-primary)] shrink-0">
        <span className="text-[9px] font-bold uppercase tracking-widest text-[var(--text-muted)]">
          Date
        </span>
        <span className="text-[9px] font-bold uppercase tracking-widest text-[var(--text-muted)] text-right">
          Scanned
        </span>
        <span className="text-[9px] font-bold uppercase tracking-widest text-[var(--text-muted)] text-right">
          Threats
        </span>
        <span className="text-[9px] font-bold uppercase tracking-widest text-[var(--text-muted)] text-right">
          Duration
        </span>
      </div>

      {/* Rows */}
      <div className="flex-1 overflow-y-auto divide-y divide-[var(--border-primary)]">
        {scanList.map((scan) => (
          <div
            key={scan.scan_id}
            className="grid grid-cols-4 gap-2 px-3 py-2.5 hover:bg-[var(--bg-card-hover)] transition-colors items-center"
          >
            <span className="text-xs text-[var(--text-secondary)]">
              {formatDate(scan.started_at)}
            </span>
            <span className="text-xs font-mono text-[var(--text-primary)] text-right">
              {formatCompact(scan.accounts_scanned)}
            </span>
            <span
              className={`text-xs font-mono text-right ${scan.threats_found > 0 ? 'text-[var(--accent-danger)]' : 'text-[var(--text-muted)]'}`}
            >
              {scan.threats_found}
            </span>
            <span className="text-xs font-mono text-[var(--text-muted)] text-right">
              {formatDuration(scan.duration_ms)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
