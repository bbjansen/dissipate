import type { DockviewApi } from 'dockview-react'
import type { PanelDefinition, LayoutPresetDefinition } from '@/shared/components/DockviewWorkspace'

// ---------------------------------------------------------------------------
// Panel definitions with metadata
// ---------------------------------------------------------------------------

export const HOME_PANELS: PanelDefinition[] = [
  {
    id: 'kpi-cards',
    title: 'Key Performance Indicators',
    description: 'Headline stats: observations, accounts, edges, alerts',
    category: 'Overview',
    icon: 'M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z',
  },
  {
    id: 'insights',
    title: 'Insights',
    description: 'Automated anomaly detection and trend analysis',
    category: 'Overview',
    icon: 'M12 18v-5.25m0 0a6.01 6.01 0 001.5-.189m-1.5.189a6.01 6.01 0 01-1.5-.189m3.75 7.478a12.06 12.06 0 01-4.5 0m3.75 2.383a14.406 14.406 0 01-3 0M14.25 18v-.192c0-.983.658-1.823 1.508-2.316a7.5 7.5 0 10-7.517 0c.85.493 1.509 1.333 1.509 2.316V18',
  },
  {
    id: 'risk-matrix',
    title: 'Campaign Risk Matrix',
    description: 'Sophistication vs scale heatmap for active campaigns',
    category: 'Campaigns',
    icon: 'M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6z',
  },
  // Quick Actions removed — replaced by Cmd+K command palette
  {
    id: 'collector-health',
    title: 'Collector Health',
    description: 'Data source trust tiers and health status',
    category: 'Infrastructure',
    icon: 'M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z',
  },
  {
    id: 'throughput',
    title: 'Throughput',
    description: 'Observation volume over 24h with trend lines',
    category: 'Infrastructure',
    icon: 'M2.25 18L9 11.25l4.306 4.307a11.95 11.95 0 015.814-5.519l2.74-1.22m0 0l-5.94-2.28m5.94 2.28l-2.28 5.941',
  },
  {
    id: 'score-distribution',
    title: 'Score Distribution',
    description: 'Automation score histogram across all accounts',
    category: 'Accounts',
    icon: 'M10.5 6a7.5 7.5 0 107.5 7.5h-7.5V6z',
  },
  {
    id: 'campaign-heatmap',
    title: 'Campaign Heatmap',
    description: 'Activity intensity over the past 7 days by hour',
    category: 'Campaigns',
    icon: 'M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5',
  },
  {
    id: 'top-suspicious',
    title: 'Top Suspicious Accounts',
    description: 'Highest coordination scores with drilldown',
    category: 'Accounts',
    icon: 'M18 18.72a9.094 9.094 0 003.741-.479 3 3 0 00-4.682-2.72m.94 3.198l.001.031c0 .225-.012.447-.037.666A11.944 11.944 0 0112 21c-2.17 0-4.207-.576-5.963-1.584A6.062 6.062 0 016 18.719m12 0a5.971 5.971 0 00-.941-3.197m0 0A5.995 5.995 0 0012 12.75a5.995 5.995 0 00-5.058 2.772m0 0a3 3 0 00-4.681 2.72 8.986 8.986 0 003.74.477m.94-3.197a5.971 5.971 0 00-.94 3.197M15 6.75a3 3 0 11-6 0 3 3 0 016 0zm6 3a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0zm-13.5 0a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0z',
  },
  {
    id: 'recent-alerts',
    title: 'Recent Alerts',
    description: 'Live alert feed with severity indicators',
    category: 'Alerts',
    icon: 'M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0',
  },
  {
    id: 'llm-cost-kpi',
    title: 'LLM Cost Overview',
    description: 'Real spend vs imputed cost and Max subscription savings',
    category: 'FinOps',
    icon: 'M12 6v12m-3-2.818.879.659 1.171-1.171.879-.659M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  },
  {
    id: 'llm-token-kpi',
    title: 'Token Usage',
    description: 'Total token consumption across all LLM providers',
    category: 'FinOps',
    icon: 'M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343',
  },
  {
    id: 'llm-cache-kpi',
    title: 'Cache & Latency',
    description: 'Cache hit rate, average latency, and error count',
    category: 'FinOps',
    icon: 'M13 10V3L4 14h7v7l9-11h-7z',
  },
  {
    id: 'llm-cost-timeline',
    title: 'LLM Cost Timeline',
    description: 'Real vs imputed costs over time',
    category: 'FinOps',
    icon: 'M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75z',
  },
  {
    id: 'llm-model-distribution',
    title: 'Model Distribution',
    description: 'LLM call distribution by model',
    category: 'FinOps',
    icon: 'M10.5 6a7.5 7.5 0 107.5 7.5h-7.5V6z',
  },
  {
    id: 'llm-model-performance',
    title: 'Model Performance',
    description: 'Per-model metrics: calls, latency, errors, cost',
    category: 'FinOps',
    icon: 'M3.75 12h16.5m-16.5 3.75h16.5M3.75 19.5h16.5M5.625 4.5h12.75',
  },
  {
    id: 'llm-cost-by-tier',
    title: 'Cost by Tier',
    description: 'Cost breakdown: triage vs full vs embedding',
    category: 'FinOps',
    icon: 'M3 4.5h14.25M3 9h9.75M3 13.5h5.25m5.25-.75L17.25 9m0 0L21 12.75M17.25 9v12',
  },
  {
    id: 'personal-threat',
    title: 'Personal Threat Monitor',
    description: 'Your personal feed health and extension status',
    category: 'Personal',
    icon: 'M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  },
]

// ---------------------------------------------------------------------------
// Layout presets — 5 role-based configurations
// ---------------------------------------------------------------------------

export const HOME_PRESETS: LayoutPresetDefinition[] = [
  {
    key: 'analyst',
    name: 'Analyst',
    description: 'Data-dense investigation layout with tabbed panels for deep analysis',
    icon: 'M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m5.231 13.481L15 17.25m-4.5-15H5.625c-.621 0-1.125.504-1.125 1.125v16.5c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9zm3.75 11.625a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z',
  },
  {
    key: 'executive',
    name: 'Executive Brief',
    description: 'High-level KPIs, risk overview, and trend charts for leadership',
    icon: 'M3.75 3v11.25A2.25 2.25 0 006 16.5h2.25M3.75 3h-1.5m1.5 0h16.5m0 0h1.5m-1.5 0v11.25A2.25 2.25 0 0118 16.5h-2.25m-7.5 0h7.5m-7.5 0l-1 3m8.5-3l1 3m0 0l.5 1.5m-.5-1.5h-9.5m0 0l-.5 1.5',
  },
  {
    key: 'soc',
    name: 'SOC Watch',
    description: 'Alert-focused real-time monitoring for security operations',
    icon: 'M12 9v3.75m0-10.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.75c0 5.592 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.57-.598-3.75h-.152c-3.196 0-6.1-1.248-8.25-3.285z',
  },
  {
    key: 'investigator',
    name: 'Investigator',
    description: 'Campaign and account deep-dive with risk matrix and scores',
    icon: 'M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z',
  },
  {
    key: 'minimal',
    name: 'Minimal',
    description: 'Clean starting point with KPIs and quick actions only',
    icon: 'M3.75 9h16.5m-16.5 6.75h16.5',
  },
]

// ---------------------------------------------------------------------------
// Preset builders
// ---------------------------------------------------------------------------

export const guestPanels = ['kpi-cards', 'throughput', 'campaign-heatmap', 'top-suspicious', 'recent-alerts', 'personal-threat']

export function buildHomePreset(api: DockviewApi, presetKey: string) {
  switch (presetKey) {
    case 'analyst':
      return buildAnalyst(api)
    case 'executive':
      return buildExecutive(api)
    case 'soc':
      return buildSoc(api)
    case 'investigator':
      return buildInvestigator(api)
    case 'minimal':
      return buildMinimal(api)
    default:
      return buildAnalyst(api)
  }
}

// ── Analyst: Inverted pyramid, F-pattern, all data accessible ──
// KPIs strip top, hero 65/35 split, detail bottom
function buildAnalyst(api: DockviewApi) {
  // Top strip: KPI cards (full width, thin)
  const kpi = api.addPanel({
    id: 'kpi-cards', component: 'kpi-cards', title: 'Key Performance Indicators',
  })

  // Hero row: Top Suspicious (65%) + Recent Alerts (35%)
  const topSuspicious = api.addPanel({
    id: 'top-suspicious', component: 'top-suspicious', title: 'Top Suspicious Accounts',
    position: { referencePanel: kpi, direction: 'below' },
  })
  const alerts = api.addPanel({
    id: 'recent-alerts', component: 'recent-alerts', title: 'Recent Alerts',
    position: { referencePanel: topSuspicious, direction: 'right' },
  })

  // Mid row: Throughput (60%) + Campaign Heatmap / Risk Matrix (40%)
  const throughput = api.addPanel({
    id: 'throughput', component: 'throughput', title: 'Throughput',
    position: { referencePanel: topSuspicious, direction: 'below' },
  })
  const heatmap = api.addPanel({
    id: 'campaign-heatmap', component: 'campaign-heatmap', title: 'Campaign Heatmap',
    position: { referencePanel: throughput, direction: 'right' },
  })
  api.addPanel({
    id: 'risk-matrix', component: 'risk-matrix', title: 'Campaign Risk Matrix',
    position: { referencePanel: heatmap, direction: 'within' },
    inactive: true,
  })

  // Bottom row: Insights / Score Distribution + Collector Health
  const insights = api.addPanel({
    id: 'insights', component: 'insights', title: 'Insights',
    position: { referencePanel: throughput, direction: 'below' },
  })
  api.addPanel({
    id: 'score-distribution', component: 'score-distribution', title: 'Score Distribution',
    position: { referencePanel: insights, direction: 'within' },
    inactive: true,
  })
  api.addPanel({
    id: 'collector-health', component: 'collector-health', title: 'Collector Health',
    position: { referencePanel: insights, direction: 'right' },
  })
}

// ── Executive: KPIs dominant, high-level trends only ──
function buildExecutive(api: DockviewApi) {
  const kpi = api.addPanel({
    id: 'kpi-cards', component: 'kpi-cards', title: 'Key Performance Indicators',
  })
  api.addPanel({
    id: 'insights', component: 'insights', title: 'Insights',
    position: { referencePanel: kpi, direction: 'within' },
    inactive: true,
  })

  const risk = api.addPanel({
    id: 'risk-matrix', component: 'risk-matrix', title: 'Campaign Risk Matrix',
    position: { referencePanel: kpi, direction: 'right' },
  })

  const throughput = api.addPanel({
    id: 'throughput', component: 'throughput', title: 'Throughput',
    position: { referencePanel: kpi, direction: 'below' },
  })
  api.addPanel({
    id: 'campaign-heatmap', component: 'campaign-heatmap', title: 'Campaign Heatmap',
    position: { referencePanel: throughput, direction: 'within' },
    inactive: true,
  })

  api.addPanel({
    id: 'collector-health', component: 'collector-health', title: 'Collector Health',
    position: { referencePanel: risk, direction: 'below' },
  })
}

// ── SOC Watch: Alerts 60% of screen, supporting context ──
function buildSoc(api: DockviewApi) {
  // Alerts hero — dominant panel
  const alerts = api.addPanel({
    id: 'recent-alerts', component: 'recent-alerts', title: 'Recent Alerts',
  })
  api.addPanel({
    id: 'kpi-cards', component: 'kpi-cards', title: 'Key Performance Indicators',
    position: { referencePanel: alerts, direction: 'within' },
    inactive: true,
  })

  // Right sidebar: top suspicious + collector health
  const topSuspicious = api.addPanel({
    id: 'top-suspicious', component: 'top-suspicious', title: 'Top Suspicious Accounts',
    position: { referencePanel: alerts, direction: 'right' },
  })

  // Bottom: throughput + heatmap
  const throughput = api.addPanel({
    id: 'throughput', component: 'throughput', title: 'Throughput',
    position: { referencePanel: alerts, direction: 'below' },
  })
  api.addPanel({
    id: 'collector-health', component: 'collector-health', title: 'Collector Health',
    position: { referencePanel: throughput, direction: 'right' },
  })
}

// ── Investigator: Risk + score analysis, deep dive ──
function buildInvestigator(api: DockviewApi) {
  const risk = api.addPanel({
    id: 'risk-matrix', component: 'risk-matrix', title: 'Campaign Risk Matrix',
  })
  api.addPanel({
    id: 'campaign-heatmap', component: 'campaign-heatmap', title: 'Campaign Heatmap',
    position: { referencePanel: risk, direction: 'within' },
    inactive: true,
  })

  const scoreDist = api.addPanel({
    id: 'score-distribution', component: 'score-distribution', title: 'Score Distribution',
    position: { referencePanel: risk, direction: 'right' },
  })
  api.addPanel({
    id: 'insights', component: 'insights', title: 'Insights',
    position: { referencePanel: scoreDist, direction: 'within' },
    inactive: true,
  })

  const topSuspicious = api.addPanel({
    id: 'top-suspicious', component: 'top-suspicious', title: 'Top Suspicious Accounts',
    position: { referencePanel: risk, direction: 'below' },
  })
  api.addPanel({
    id: 'recent-alerts', component: 'recent-alerts', title: 'Recent Alerts',
    position: { referencePanel: topSuspicious, direction: 'right' },
  })
}

// ── Minimal: Clean starting point ──
function buildMinimal(api: DockviewApi) {
  const kpi = api.addPanel({
    id: 'kpi-cards', component: 'kpi-cards', title: 'Key Performance Indicators',
  })
  api.addPanel({
    id: 'recent-alerts', component: 'recent-alerts', title: 'Recent Alerts',
    position: { referencePanel: kpi, direction: 'below' },
  })
}
