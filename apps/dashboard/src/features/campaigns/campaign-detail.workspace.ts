import type { DockviewApi } from 'dockview-react'
import type { PanelDefinition, LayoutPresetDefinition } from '@/shared/components/DockviewWorkspace'

// ---------------------------------------------------------------------------
// Panel definitions
// ---------------------------------------------------------------------------

export const CAMPAIGN_DETAIL_PANELS: PanelDefinition[] = [
  {
    id: 'campaign-summary',
    title: 'Campaign Summary',
    description: 'Key details, narratives, hashtags, and confidence radar',
    category: 'Overview',
    icon: 'M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25z',
  },
  {
    id: 'campaign-evidence',
    title: 'Evidence Feed',
    description: 'Chronological observation feed with evidence details',
    category: 'Investigation',
    icon: 'M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z',
  },
  {
    id: 'campaign-timeline',
    title: 'Activity Timeline',
    description: 'Observation count and coordination score over time',
    category: 'Analysis',
    icon: 'M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z',
  },
  {
    id: 'campaign-evolution',
    title: 'Evolution Timeline',
    description: 'Campaign lifecycle milestones and state transitions',
    category: 'Overview',
    icon: 'M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z',
  },
  {
    id: 'campaign-signals',
    title: 'Signals',
    description: 'Detected coordination signal flags and confidence levels',
    category: 'Investigation',
    icon: 'M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z',
  },
  {
    id: 'campaign-related',
    title: 'Related Campaigns',
    description: 'Campaigns sharing narratives, hashtags, or accounts',
    category: 'Intelligence',
    icon: 'M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1',
  },
  {
    id: 'campaign-network',
    title: 'Coordination Network',
    description: 'Force-directed graph of coordinated accounts',
    category: 'Network',
    icon: 'M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9',
  },
  {
    id: 'campaign-threat',
    title: 'Threat Assessment',
    description: 'Threat level, sophistication, and impact analysis',
    category: 'Overview',
    icon: 'M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z',
  },
  {
    id: 'campaign-tactics',
    title: 'Tactic Mapping',
    description: 'DISARM framework tactic radar with signal matching',
    category: 'Intelligence',
    icon: 'M9 6.75V15m6-6v8.25m.503 3.498l4.875-2.437c.381-.19.622-.58.622-1.006V4.82c0-.836-.88-1.38-1.628-1.006l-3.869 1.934c-.317.159-.69.159-1.006 0L9.503 3.252a1.125 1.125 0 00-1.006 0L3.622 5.689C3.24 5.88 3 6.27 3 6.695V19.18c0 .836.88 1.38 1.628 1.006l3.869-1.934c.317-.159.69-.159 1.006 0l4.994 2.497c.317.158.69.158 1.006 0z',
  },
  {
    id: 'campaign-ioc',
    title: 'Indicators of Compromise',
    description: 'Accounts, hashtags, URLs, and patterns flagged as IOCs',
    category: 'Intelligence',
    icon: 'M7.864 4.243A7.5 7.5 0 0119.5 10.5c0 2.92-.556 5.709-1.568 8.268M5.742 6.364A7.465 7.465 0 004.5 10.5a7.464 7.464 0 01-1.15 3.993m1.989 3.559A11.209 11.209 0 008.25 10.5a3.75 3.75 0 117.5 0c0 .527-.021 1.049-.064 1.565M12 10.5a14.94 14.94 0 01-3.6 9.75m6.633-4.596a18.666 18.666 0 01-2.485 5.33',
  },
  {
    id: 'campaign-confidence',
    title: 'Confidence Trend',
    description: 'Structural, temporal, content, and behavioral confidence over time',
    category: 'Analysis',
    icon: 'M2.25 18L9 11.25l4.306 4.307a11.95 11.95 0 015.814-5.519l2.74-1.22m0 0l-5.94-2.28m5.94 2.28l-2.28 5.941',
  },
  {
    id: 'campaign-overlap',
    title: 'Campaign Overlap',
    description: 'Shared accounts and narratives between related campaigns',
    category: 'Analysis',
    icon: 'M7.5 21L3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5',
  },
  {
    id: 'campaign-workflow',
    title: 'Workflow',
    description: 'Guardian voting or analyst review actions',
    category: 'Workflow',
    icon: 'M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  },
  {
    id: 'campaign-notes',
    title: 'Investigation Notes',
    description: 'Local markdown notes for the investigation',
    category: 'Workflow',
    icon: 'M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0115.75 21H5.25A2.25 2.25 0 013 18.75V8.25A2.25 2.25 0 015.25 6H10',
  },
  {
    id: 'campaign-botscore',
    title: 'Bot Score Breakdown',
    description: 'Automation, coordination, regularity, and burst scores',
    category: 'Analysis',
    icon: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z',
  },
]

// ---------------------------------------------------------------------------
// Layout presets
// ---------------------------------------------------------------------------

export const CAMPAIGN_DETAIL_PRESETS: LayoutPresetDefinition[] = [
  {
    key: 'investigation',
    name: 'Investigation',
    description: 'All panels with evidence feed and network graph prominent',
    icon: 'M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z',
  },
  {
    key: 'briefing',
    name: 'Briefing',
    description: 'Summary, threat assessment, and IOCs for quick assessment',
    icon: 'M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z M15 12a3 3 0 11-6 0 3 3 0 016 0z',
  },
  {
    key: 'timeline',
    name: 'Timeline',
    description: 'Evolution, activity timeline, and confidence trend prominent',
    icon: 'M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z',
  },
]

// ---------------------------------------------------------------------------
// Preset builders
// ---------------------------------------------------------------------------

export const guestPanels = ['campaign-summary', 'campaign-network', 'campaign-threat']

export function buildCampaignDetailPreset(api: DockviewApi, presetKey: string) {
  switch (presetKey) {
    case 'investigation':
      return buildInvestigation(api)
    case 'briefing':
      return buildBriefing(api)
    case 'timeline':
      return buildTimeline(api)
    default:
      return buildInvestigation(api)
  }
}

// Investigation: All panels, evidence + graph hero
function buildInvestigation(api: DockviewApi) {
  // Top-left: Evidence Feed (hero)
  const evidence = api.addPanel({
    id: 'campaign-evidence',
    component: 'campaign-evidence',
    title: 'Evidence Feed',
  })

  // Top-right: Coordination Network (hero)
  const network = api.addPanel({
    id: 'campaign-network',
    component: 'campaign-network',
    title: 'Coordination Network',
    position: { referencePanel: evidence, direction: 'right' },
  })

  // Top-left below evidence: Threat Assessment
  const threat = api.addPanel({
    id: 'campaign-threat',
    component: 'campaign-threat',
    title: 'Threat Assessment',
    position: { referencePanel: evidence, direction: 'below' },
  })

  // Tabbed with threat: Bot Score Breakdown
  api.addPanel({
    id: 'campaign-botscore',
    component: 'campaign-botscore',
    title: 'Bot Score Breakdown',
    position: { referencePanel: threat, direction: 'within' },
    inactive: true,
  })

  // Right of threat: Summary
  const summary = api.addPanel({
    id: 'campaign-summary',
    component: 'campaign-summary',
    title: 'Campaign Summary',
    position: { referencePanel: threat, direction: 'right' },
  })

  // Below network: Signals
  const signals = api.addPanel({
    id: 'campaign-signals',
    component: 'campaign-signals',
    title: 'Signals',
    position: { referencePanel: network, direction: 'below' },
  })

  // Tabbed with signals: Related Campaigns
  api.addPanel({
    id: 'campaign-related',
    component: 'campaign-related',
    title: 'Related Campaigns',
    position: { referencePanel: signals, direction: 'within' },
    inactive: true,
  })

  // Bottom row: Timeline
  const timeline = api.addPanel({
    id: 'campaign-timeline',
    component: 'campaign-timeline',
    title: 'Activity Timeline',
    position: { referencePanel: threat, direction: 'below' },
  })

  // Tabbed with timeline: Confidence
  api.addPanel({
    id: 'campaign-confidence',
    component: 'campaign-confidence',
    title: 'Confidence Trend',
    position: { referencePanel: timeline, direction: 'within' },
    inactive: true,
  })

  // Bottom right: IOC
  const ioc = api.addPanel({
    id: 'campaign-ioc',
    component: 'campaign-ioc',
    title: 'Indicators of Compromise',
    position: { referencePanel: timeline, direction: 'right' },
  })

  // Tabbed with IOC: Tactics
  api.addPanel({
    id: 'campaign-tactics',
    component: 'campaign-tactics',
    title: 'Tactic Mapping',
    position: { referencePanel: ioc, direction: 'within' },
    inactive: true,
  })

  // Tabbed with IOC: Evolution
  api.addPanel({
    id: 'campaign-evolution',
    component: 'campaign-evolution',
    title: 'Evolution Timeline',
    position: { referencePanel: ioc, direction: 'within' },
    inactive: true,
  })

  // Tabbed with IOC: Overlap
  api.addPanel({
    id: 'campaign-overlap',
    component: 'campaign-overlap',
    title: 'Campaign Overlap',
    position: { referencePanel: ioc, direction: 'within' },
    inactive: true,
  })

  // Bottom-most: Workflow
  const workflow = api.addPanel({
    id: 'campaign-workflow',
    component: 'campaign-workflow',
    title: 'Workflow',
    position: { referencePanel: timeline, direction: 'below' },
  })

  // Tabbed with workflow: Notes
  api.addPanel({
    id: 'campaign-notes',
    component: 'campaign-notes',
    title: 'Investigation Notes',
    position: { referencePanel: workflow, direction: 'within' },
    inactive: true,
  })
}

// Briefing: Summary + Threat Assessment + IOCs
function buildBriefing(api: DockviewApi) {
  // Left: Summary
  const summary = api.addPanel({
    id: 'campaign-summary',
    component: 'campaign-summary',
    title: 'Campaign Summary',
  })

  // Right: Threat Assessment
  const threat = api.addPanel({
    id: 'campaign-threat',
    component: 'campaign-threat',
    title: 'Threat Assessment',
    position: { referencePanel: summary, direction: 'right' },
  })

  // Below left: IOCs
  const ioc = api.addPanel({
    id: 'campaign-ioc',
    component: 'campaign-ioc',
    title: 'Indicators of Compromise',
    position: { referencePanel: summary, direction: 'below' },
  })

  // Tabbed with IOC: Tactics
  api.addPanel({
    id: 'campaign-tactics',
    component: 'campaign-tactics',
    title: 'Tactic Mapping',
    position: { referencePanel: ioc, direction: 'within' },
    inactive: true,
  })

  // Below right: Bot Score
  const botscore = api.addPanel({
    id: 'campaign-botscore',
    component: 'campaign-botscore',
    title: 'Bot Score Breakdown',
    position: { referencePanel: threat, direction: 'below' },
  })

  // Tabbed with botscore: Signals
  api.addPanel({
    id: 'campaign-signals',
    component: 'campaign-signals',
    title: 'Signals',
    position: { referencePanel: botscore, direction: 'within' },
    inactive: true,
  })
}

// Timeline: Evolution + Activity Timeline + Confidence prominent
function buildTimeline(api: DockviewApi) {
  // Top full width: Evolution Timeline
  const evolution = api.addPanel({
    id: 'campaign-evolution',
    component: 'campaign-evolution',
    title: 'Evolution Timeline',
  })

  // Below left: Activity Timeline
  const timeline = api.addPanel({
    id: 'campaign-timeline',
    component: 'campaign-timeline',
    title: 'Activity Timeline',
    position: { referencePanel: evolution, direction: 'below' },
  })

  // Below right: Confidence Trend
  const confidence = api.addPanel({
    id: 'campaign-confidence',
    component: 'campaign-confidence',
    title: 'Confidence Trend',
    position: { referencePanel: timeline, direction: 'right' },
  })

  // Bottom left: Overlap
  const overlap = api.addPanel({
    id: 'campaign-overlap',
    component: 'campaign-overlap',
    title: 'Campaign Overlap',
    position: { referencePanel: timeline, direction: 'below' },
  })

  // Tabbed with overlap: Related
  api.addPanel({
    id: 'campaign-related',
    component: 'campaign-related',
    title: 'Related Campaigns',
    position: { referencePanel: overlap, direction: 'within' },
    inactive: true,
  })

  // Bottom right: Summary
  api.addPanel({
    id: 'campaign-summary',
    component: 'campaign-summary',
    title: 'Campaign Summary',
    position: { referencePanel: confidence, direction: 'below' },
  })
}
