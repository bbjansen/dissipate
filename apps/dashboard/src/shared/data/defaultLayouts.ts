import type { Layout } from 'react-grid-layout'

/**
 * Analyst Default: data-dense, everything visible.
 * Full row of KPIs, insights + risk matrix side by side, all charts,
 * alerts + accounts feeds.
 */
export const analystDefaultLayout: Layout[] = [
  { i: 'kpi-cards',          x: 0,  y: 0,  w: 12, h: 2, minW: 6,  minH: 2 },
  { i: 'insights',           x: 0,  y: 2,  w: 6,  h: 3, minW: 4,  minH: 2 },
  { i: 'risk-matrix',        x: 6,  y: 2,  w: 6,  h: 3, minW: 4,  minH: 2 },
  { i: 'quick-actions',      x: 0,  y: 5,  w: 12, h: 2, minW: 6,  minH: 2 },
  { i: 'collector-health',   x: 0,  y: 7,  w: 6,  h: 3, minW: 4,  minH: 2 },
  { i: 'throughput',         x: 0,  y: 10, w: 6,  h: 4, minW: 4,  minH: 3 },
  { i: 'score-distribution', x: 6,  y: 10, w: 6,  h: 4, minW: 4,  minH: 3 },
  { i: 'campaign-heatmap',   x: 0,  y: 14, w: 12, h: 3, minW: 6,  minH: 2 },
  { i: 'top-suspicious',     x: 0,  y: 17, w: 6,  h: 4, minW: 4,  minH: 3 },
  { i: 'recent-alerts',      x: 6,  y: 17, w: 6,  h: 4, minW: 4,  minH: 3 },
]

/**
 * CISO Executive: high-level, minimal detail.
 * Large KPI row, large risk matrix, throughput chart, campaign heatmap.
 * Hides: score distribution, collector health, top accounts details.
 */
export const cisoExecutiveLayout: Layout[] = [
  { i: 'kpi-cards',          x: 0,  y: 0,  w: 12, h: 3, minW: 6,  minH: 2 },
  { i: 'risk-matrix',        x: 0,  y: 3,  w: 12, h: 4, minW: 6,  minH: 3 },
  { i: 'throughput',         x: 0,  y: 7,  w: 12, h: 4, minW: 6,  minH: 3 },
  { i: 'campaign-heatmap',   x: 0,  y: 11, w: 12, h: 4, minW: 6,  minH: 2 },
  // Hidden widgets: pushed off-screen with w=0,h=0 static
  { i: 'insights',           x: 0,  y: 0,  w: 0,  h: 0, static: true },
  { i: 'quick-actions',      x: 0,  y: 0,  w: 0,  h: 0, static: true },
  { i: 'collector-health',   x: 0,  y: 0,  w: 0,  h: 0, static: true },
  { i: 'score-distribution', x: 0,  y: 0,  w: 0,  h: 0, static: true },
  { i: 'top-suspicious',     x: 0,  y: 0,  w: 0,  h: 0, static: true },
  { i: 'recent-alerts',      x: 0,  y: 0,  w: 0,  h: 0, static: true },
]

/**
 * SOC Operator: alert-focused.
 * KPIs + alerts stats prominent, recent alerts large, throughput visible.
 * Hides: risk matrix, insights, score distribution, heatmap.
 */
export const socOperatorLayout: Layout[] = [
  { i: 'kpi-cards',          x: 0,  y: 0,  w: 12, h: 2, minW: 6,  minH: 2 },
  { i: 'recent-alerts',      x: 0,  y: 2,  w: 12, h: 5, minW: 6,  minH: 3 },
  { i: 'throughput',         x: 0,  y: 7,  w: 6,  h: 4, minW: 4,  minH: 3 },
  { i: 'quick-actions',      x: 6,  y: 7,  w: 6,  h: 4, minW: 4,  minH: 2 },
  { i: 'top-suspicious',     x: 0,  y: 11, w: 12, h: 4, minW: 6,  minH: 3 },
  // Hidden widgets
  { i: 'insights',           x: 0,  y: 0,  w: 0,  h: 0, static: true },
  { i: 'risk-matrix',        x: 0,  y: 0,  w: 0,  h: 0, static: true },
  { i: 'collector-health',   x: 0,  y: 0,  w: 0,  h: 0, static: true },
  { i: 'score-distribution', x: 0,  y: 0,  w: 0,  h: 0, static: true },
  { i: 'campaign-heatmap',   x: 0,  y: 0,  w: 0,  h: 0, static: true },
]

/**
 * Map of role identifiers to their default layout definitions.
 */
export const roleDefaultLayouts: Record<string, { name: string; layout: Layout[] }> = {
  analyst: {
    name: 'Analyst Default',
    layout: analystDefaultLayout,
  },
  ciso: {
    name: 'CISO Executive',
    layout: cisoExecutiveLayout,
  },
  soc: {
    name: 'SOC Operator',
    layout: socOperatorLayout,
  },
}
