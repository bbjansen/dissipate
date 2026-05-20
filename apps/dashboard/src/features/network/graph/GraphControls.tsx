'use client'

export function GraphControls() {
  return (
    <div className="pointer-events-none absolute bottom-4 left-4">
      <div className="flex items-center gap-3 rounded-lg border border-border/20 bg-surface-card px-3 py-1.5 backdrop-blur-sm">
        <span className="flex items-center gap-1 text-[10px] text-content-muted">
          <kbd className="rounded border border-border/40 bg-gray-800/60 px-1 py-0.5 font-mono text-[9px] text-content-secondary">
            +
          </kbd>
          <kbd className="rounded border border-border/40 bg-gray-800/60 px-1 py-0.5 font-mono text-[9px] text-content-secondary">
            -
          </kbd>
          zoom
        </span>
        <span className="text-[10px] text-content-muted">|</span>
        <span className="text-[10px] text-content-muted">drag to pan</span>
        <span className="text-[10px] text-content-muted">|</span>
        <span className="text-[10px] text-content-muted">drag node to reposition</span>
        <span className="text-[10px] text-content-muted">|</span>
        <span className="text-[10px] text-content-muted">
          click node to inspect
        </span>
        <span className="text-[10px] text-content-muted">|</span>
        <span className="text-[10px] text-content-muted">right-click for menu</span>
        <span className="text-[10px] text-content-muted">|</span>
        <span className="flex items-center gap-1 text-[10px] text-content-muted">
          <kbd className="rounded border border-border/40 bg-gray-800/60 px-1 py-0.5 font-mono text-[9px] text-content-secondary">
            Shift
          </kbd>
          +click to select
        </span>
      </div>
    </div>
  )
}
