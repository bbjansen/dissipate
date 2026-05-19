import type { DockviewApi } from 'dockview-react'
import type { PanelDefinition, LayoutPresetDefinition } from '@/shared/components/DockviewWorkspace'

// ---------------------------------------------------------------------------
// Panel definitions
// ---------------------------------------------------------------------------

export const INVESTIGATION_DETAIL_PANELS: PanelDefinition[] = [
  {
    id: 'evidence-board',
    title: 'Evidence Board',
    description: 'Evidence items grouped by type with pin and remove actions',
    category: 'Evidence',
    icon: 'M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z',
  },
  {
    id: 'investigation-notes',
    title: 'Notes',
    description: 'Analyst notes with author attribution and timestamps',
    category: 'Collaboration',
    icon: 'M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z',
  },
  {
    id: 'investigation-timeline',
    title: 'Timeline',
    description: 'Chronological feed of items and notes added to the investigation',
    category: 'Overview',
    icon: 'M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z',
  },
  {
    id: 'investigation-summary',
    title: 'Summary',
    description: 'Severity, evidence breakdown, top labels, date range, and analyst activity',
    category: 'Overview',
    icon: 'M3 4h18M3 8h18M3 12h12M3 16h8',
  },
  {
    id: 'investigation-actions',
    title: 'Actions',
    description: 'Close, export, or archive the investigation',
    category: 'Management',
    icon: 'M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.324.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 011.37.49l1.296 2.247a1.125 1.125 0 01-.26 1.431l-1.003.827c-.293.24-.438.613-.431.992a6.759 6.759 0 010 .255c-.007.378.138.75.43.99l1.005.828c.424.35.534.954.26 1.43l-1.298 2.247a1.125 1.125 0 01-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.57 6.57 0 01-.22.128c-.331.183-.581.495-.644.869l-.213 1.28c-.09.543-.56.941-1.11.941h-2.594c-.55 0-1.02-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 01-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 01-1.369-.49l-1.297-2.247a1.125 1.125 0 01.26-1.431l1.004-.827c.292-.24.437-.613.43-.992a6.932 6.932 0 010-.255c.007-.378-.138-.75-.43-.99l-1.004-.828a1.125 1.125 0 01-.26-1.43l1.297-2.247a1.125 1.125 0 011.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.087.22-.128.332-.183.582-.495.644-.869l.214-1.281z M15 12a3 3 0 11-6 0 3 3 0 016 0z',
  },
]

// ---------------------------------------------------------------------------
// Layout presets
// ---------------------------------------------------------------------------

export const INVESTIGATION_DETAIL_PRESETS: LayoutPresetDefinition[] = [
  {
    key: 'cyber',
    name: 'Cyber',
    description: 'Evidence-focused layout with notes and timeline sidebar',
    icon: 'M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z',
  },
  {
    key: 'legal',
    name: 'Legal',
    description: 'Notes-dominant layout for documentation and legal review',
    icon: 'M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25',
  },
  {
    key: 'technical',
    name: 'Technical',
    description: 'Evidence and summary for technical analysis',
    icon: 'M17.25 6.75L22.5 12l-5.25 5.25m-10.5 0L1.5 12l5.25-5.25m7.5-3l-4.5 16.5',
  },
  {
    key: 'triage',
    name: 'Triage',
    description: 'Quick assessment with evidence and actions sidebar',
    icon: 'M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z',
  },
  {
    key: 'full',
    name: 'Full',
    description: 'All panels visible for comprehensive investigation review',
    icon: 'M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z',
  },
]

// ---------------------------------------------------------------------------
// Preset builders
// ---------------------------------------------------------------------------

export function buildInvestigationDetailPreset(api: DockviewApi, presetKey: string) {
  switch (presetKey) {
    case 'cyber':
      return buildCyber(api)
    case 'legal':
      return buildLegal(api)
    case 'technical':
      return buildTechnical(api)
    case 'triage':
      return buildTriage(api)
    case 'full':
      return buildFull(api)
    default:
      return buildCyber(api)
  }
}

// Cyber: Evidence Board (60% left) + Notes (top-right 25%) + Timeline (bottom-right, tabbed with Summary)
function buildCyber(api: DockviewApi) {
  const evidenceBoard = api.addPanel({
    id: 'evidence-board',
    component: 'evidence-board',
    title: 'Evidence Board',
  })

  const notes = api.addPanel({
    id: 'investigation-notes',
    component: 'investigation-notes',
    title: 'Notes',
    position: { referencePanel: evidenceBoard, direction: 'right' },
  })

  const timeline = api.addPanel({
    id: 'investigation-timeline',
    component: 'investigation-timeline',
    title: 'Timeline',
    position: { referencePanel: notes, direction: 'below' },
  })

  api.addPanel({
    id: 'investigation-summary',
    component: 'investigation-summary',
    title: 'Summary',
    position: { referencePanel: timeline, direction: 'within' },
    inactive: true,
  })
}

// Legal: Notes (50% left, dominant) + Evidence Board (top-right) + Summary (bottom-right)
function buildLegal(api: DockviewApi) {
  const notes = api.addPanel({
    id: 'investigation-notes',
    component: 'investigation-notes',
    title: 'Notes',
  })

  const evidenceBoard = api.addPanel({
    id: 'evidence-board',
    component: 'evidence-board',
    title: 'Evidence Board',
    position: { referencePanel: notes, direction: 'right' },
  })

  api.addPanel({
    id: 'investigation-summary',
    component: 'investigation-summary',
    title: 'Summary',
    position: { referencePanel: evidenceBoard, direction: 'below' },
  })
}

// Technical: Evidence Board (50% left) + Summary (top-right) + Timeline (bottom-right)
function buildTechnical(api: DockviewApi) {
  const evidenceBoard = api.addPanel({
    id: 'evidence-board',
    component: 'evidence-board',
    title: 'Evidence Board',
  })

  const summary = api.addPanel({
    id: 'investigation-summary',
    component: 'investigation-summary',
    title: 'Summary',
    position: { referencePanel: evidenceBoard, direction: 'right' },
  })

  api.addPanel({
    id: 'investigation-timeline',
    component: 'investigation-timeline',
    title: 'Timeline',
    position: { referencePanel: summary, direction: 'below' },
  })
}

// Triage: Evidence Board (70% left) + Actions + Summary (30% right)
function buildTriage(api: DockviewApi) {
  const evidenceBoard = api.addPanel({
    id: 'evidence-board',
    component: 'evidence-board',
    title: 'Evidence Board',
  })

  const actions = api.addPanel({
    id: 'investigation-actions',
    component: 'investigation-actions',
    title: 'Actions',
    position: { referencePanel: evidenceBoard, direction: 'right' },
  })

  api.addPanel({
    id: 'investigation-summary',
    component: 'investigation-summary',
    title: 'Summary',
    position: { referencePanel: actions, direction: 'below' },
  })
}

// Full: Evidence Board (40% left) + Notes (30% center) + Timeline/Summary (30% right, tabbed)
function buildFull(api: DockviewApi) {
  const evidenceBoard = api.addPanel({
    id: 'evidence-board',
    component: 'evidence-board',
    title: 'Evidence Board',
  })

  const notes = api.addPanel({
    id: 'investigation-notes',
    component: 'investigation-notes',
    title: 'Notes',
    position: { referencePanel: evidenceBoard, direction: 'right' },
  })

  const timeline = api.addPanel({
    id: 'investigation-timeline',
    component: 'investigation-timeline',
    title: 'Timeline',
    position: { referencePanel: notes, direction: 'right' },
  })

  api.addPanel({
    id: 'investigation-summary',
    component: 'investigation-summary',
    title: 'Summary',
    position: { referencePanel: timeline, direction: 'within' },
    inactive: true,
  })

  api.addPanel({
    id: 'investigation-actions',
    component: 'investigation-actions',
    title: 'Actions',
    position: { referencePanel: timeline, direction: 'below' },
  })
}
