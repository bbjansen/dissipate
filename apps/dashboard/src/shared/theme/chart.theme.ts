/**
 * Shared Recharts theme constants for consistent chart styling across all widgets.
 * Import these instead of hardcoding chart styles in each component.
 */

// Axis tick styling
export const AXIS_TICK = {
  fontSize: 9,
  fill: '#6b7280', // gray-500
  fontFamily: 'ui-monospace, monospace',
} as const

// Axis line
export const AXIS_LINE = {
  stroke: '#1e293b', // gray-800
  strokeWidth: 0.5,
} as const

// Tooltip container
export const TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: '#1f2937', // gray-800
  border: '1px solid #374151', // gray-700
  borderRadius: '8px',
  padding: '6px 10px',
  fontSize: '11px',
  fontFamily: 'ui-monospace, monospace',
  color: '#d1d5db', // gray-300
  boxShadow: '0 4px 12px rgba(0,0,0,0.4)',
}

// Tooltip label
export const TOOLTIP_LABEL_STYLE: React.CSSProperties = {
  color: '#9ca3af', // gray-400
  fontSize: '9px',
  marginBottom: '2px',
  textTransform: 'uppercase',
  letterSpacing: '0.5px',
}

// Color palette for data series
export const CHART_COLORS = {
  primary: '#22d3ee',   // cyan-400
  secondary: '#a78bfa', // violet-400
  success: '#34d399',   // emerald-400
  warning: '#fbbf24',   // amber-400
  danger: '#f87171',    // red-400
  info: '#60a5fa',      // blue-400
  muted: '#4b5563',     // gray-600
} as const

// Narrative category colors (for stacked charts)
export const CATEGORY_COLORS: Record<string, string> = {
  social_unrest: '#ef4444',
  election_integrity: '#f97316',
  health: '#3b82f6',
  economic: '#eab308',
  military: '#10b981',
  immigration: '#8b5cf6',
  other: '#4b5563',
}

// Glow filter SVG — add to chart container for glowing lines
export const GLOW_FILTER_SVG = `
<defs>
  <filter id="chart-glow" x="-20%" y="-20%" width="140%" height="140%">
    <feGaussianBlur stdDeviation="3" result="blur" />
    <feMerge>
      <feMergeNode in="blur" />
      <feMergeNode in="SourceGraphic" />
    </feMerge>
  </filter>
</defs>
`

// Area chart gradient definitions
export function areaGradient(id: string, color: string, opacity = 0.3) {
  return { id, color, opacity }
}

// Cursor style for hover
export const CURSOR_STYLE = {
  stroke: '#374151',
  strokeWidth: 1,
  strokeDasharray: '4 4',
}

// Animation config
export const ANIMATION_CONFIG = {
  duration: 800,
  easing: 'ease-out' as const,
}

// Chart container wrapper class
export const CHART_CONTAINER_CLASS = 'transition-opacity duration-500 animate-in fade-in'
