// Workspace config: primarily declarative panel + preset data. Dockview-API
// preset builders are thin imperative addPanel() shims kept inline to keep
// the layout intent visible alongside the data it operates on.
/* eslint-disable max-lines */
import type { DockviewApi } from 'dockview-react';
import type {
  PanelDefinition,
  LayoutPresetDefinition,
} from '@/shared/components/dockview-workspace';
import { buildAllWidgets } from '@/shared/workspaces/build-all-widgets';

// ---------------------------------------------------------------------------
// Panel definitions with metadata
// ---------------------------------------------------------------------------

export const CAMPAIGN_DETAIL_PANELS: PanelDefinition[] = [
  {
    id: 'campaign-summary',
    title: 'Campaign Summary',
    description: 'Key details, narratives, hashtags, and confidence radar',
    category: 'Overview',
    icon: 'file-text',
    size: 'medium',
  },
  {
    id: 'campaign-evidence',
    title: 'Evidence Feed',
    description: 'Chronological observation feed with evidence details',
    category: 'Evidence',
    icon: 'list',
    size: 'large',
  },
  {
    id: 'campaign-timeline',
    title: 'Activity Timeline',
    description: 'Observation count and coordination score over time',
    category: 'Evidence',
    icon: 'activity',
    size: 'large',
  },
  {
    id: 'campaign-evolution',
    title: 'Evolution Timeline',
    description: 'Campaign lifecycle milestones and state transitions',
    category: 'Evidence',
    icon: 'git-branch',
    size: 'large',
  },
  {
    id: 'campaign-signals',
    title: 'Signals',
    description: 'Detected coordination signal flags and confidence levels',
    category: 'Assessment',
    icon: 'radio',
    size: 'medium',
  },
  {
    id: 'campaign-related',
    title: 'Related Campaigns',
    description: 'Campaigns sharing narratives, hashtags, or accounts',
    category: 'Context',
    icon: 'git-merge',
    size: 'medium',
  },
  {
    id: 'campaign-network',
    title: 'Coordination Network',
    description: 'Force-directed graph of coordinated accounts',
    category: 'Network',
    icon: 'network',
    size: 'large',
  },
  {
    id: 'campaign-threat',
    title: 'Threat Assessment',
    description: 'Threat level, sophistication, and impact analysis',
    category: 'Assessment',
    icon: 'shield-alert',
    size: 'medium',
  },
  {
    id: 'campaign-tactics',
    title: 'Tactic Mapping',
    description: 'DISARM framework tactic radar with signal matching',
    category: 'Assessment',
    icon: 'crosshair',
    size: 'medium',
  },
  {
    id: 'campaign-ioc',
    title: 'Indicators of Compromise',
    description: 'Accounts, hashtags, URLs, and patterns flagged as IOCs',
    category: 'Action',
    icon: 'alert-octagon',
    size: 'medium',
  },
  {
    id: 'campaign-confidence',
    title: 'Confidence Trend',
    description: 'Structural, temporal, content, and behavioral confidence over time',
    category: 'Assessment',
    icon: 'gauge',
    size: 'medium',
  },
  {
    id: 'campaign-overlap',
    title: 'Campaign Overlap',
    description: 'Shared accounts and narratives between related campaigns',
    category: 'Context',
    icon: 'layers',
    size: 'medium',
  },
  {
    id: 'campaign-workflow',
    title: 'Workflow',
    description: 'Guardian voting or analyst review actions',
    category: 'Action',
    icon: 'clipboard-check',
    size: 'medium',
  },
  {
    id: 'campaign-notes',
    title: 'Investigation Notes',
    description: 'Analyst notes and annotations attached to the campaign',
    category: 'Action',
    icon: 'pencil-line',
    size: 'large',
  },
  {
    id: 'campaign-botscore',
    title: 'Bot Score Breakdown',
    description: 'Per-account automation score distribution within the campaign',
    category: 'Assessment',
    icon: 'bar-chart-3',
    size: 'small',
  },
];

// ---------------------------------------------------------------------------
// Layout presets
// ---------------------------------------------------------------------------

export const CAMPAIGN_DETAIL_PRESETS: LayoutPresetDefinition[] = [
  {
    key: 'what-is-this-campaign',
    name: 'What is this campaign?',
    description: 'Summary, threat, evidence and coordination network.',
    icon: 'target',
    group: 'narrative',
  },
  {
    key: 'how-serious',
    name: 'How serious is this?',
    description: 'Threat, confidence, tactics and signals side by side.',
    icon: 'gauge',
    group: 'narrative',
  },
  {
    key: 'who-is-involved',
    name: 'Who is involved?',
    description: 'Network graph with evidence, related campaigns, overlap.',
    icon: 'network',
    group: 'narrative',
  },
  {
    key: 'what-to-do',
    name: 'What should we do about it?',
    description: 'Workflow, IOCs, summary and evidence for response.',
    icon: 'clipboard-check',
    group: 'narrative',
  },
  {
    key: 'all-widgets',
    name: 'All Widgets',
    description: 'Every campaign panel, no tabs.',
    icon: 'layout-grid',
    group: 'advanced',
  },
];

export const CAMPAIGN_DETAIL_DEFAULT_PRESET = 'what-is-this-campaign';

// ---------------------------------------------------------------------------
// Preset builders
// ---------------------------------------------------------------------------

export const guestPanels = ['campaign-summary', 'campaign-network', 'campaign-threat'];

export function buildCampaignDetailPreset(api: DockviewApi, presetKey: string) {
  switch (presetKey) {
    case 'what-is-this-campaign':
      return buildWhatIsThis(api);
    case 'how-serious':
      return buildHowSerious(api);
    case 'who-is-involved':
      return buildWhoInvolved(api);
    case 'what-to-do':
      return buildWhatToDo(api);
    case 'all-widgets':
      return buildAllWidgets(api, CAMPAIGN_DETAIL_PANELS);
    default:
      return buildWhatIsThis(api);
  }
}

// -- What is this campaign? — summary + threat top, evidence below with network
//    tabbed within it
function buildWhatIsThis(api: DockviewApi) {
  const summary = api.addPanel({
    id: 'campaign-summary',
    component: 'campaign-summary',
    title: 'Campaign Summary',
  });

  api.addPanel({
    id: 'campaign-threat',
    component: 'campaign-threat',
    title: 'Threat Assessment',
    position: { referencePanel: summary, direction: 'right' },
  });

  const evidence = api.addPanel({
    id: 'campaign-evidence',
    component: 'campaign-evidence',
    title: 'Evidence Feed',
    position: { referencePanel: summary, direction: 'below' },
  });

  api.addPanel({
    id: 'campaign-network',
    component: 'campaign-network',
    title: 'Coordination Network',
    position: { referencePanel: evidence, direction: 'within' },
    inactive: true,
  });
}

// -- How serious is this? — threat + confidence top, tactics + signals tabbed below
function buildHowSerious(api: DockviewApi) {
  const threat = api.addPanel({
    id: 'campaign-threat',
    component: 'campaign-threat',
    title: 'Threat Assessment',
  });

  api.addPanel({
    id: 'campaign-confidence',
    component: 'campaign-confidence',
    title: 'Confidence Trend',
    position: { referencePanel: threat, direction: 'right' },
  });

  const tactics = api.addPanel({
    id: 'campaign-tactics',
    component: 'campaign-tactics',
    title: 'Tactic Mapping',
    position: { referencePanel: threat, direction: 'below' },
  });

  api.addPanel({
    id: 'campaign-signals',
    component: 'campaign-signals',
    title: 'Signals',
    position: { referencePanel: tactics, direction: 'within' },
    inactive: true,
  });
}

// -- Who is involved? — network hero, evidence + related + overlap below
function buildWhoInvolved(api: DockviewApi) {
  const network = api.addPanel({
    id: 'campaign-network',
    component: 'campaign-network',
    title: 'Coordination Network',
  });

  const evidence = api.addPanel({
    id: 'campaign-evidence',
    component: 'campaign-evidence',
    title: 'Evidence Feed',
    position: { referencePanel: network, direction: 'below' },
  });

  api.addPanel({
    id: 'campaign-related',
    component: 'campaign-related',
    title: 'Related Campaigns',
    position: { referencePanel: evidence, direction: 'right' },
  });

  api.addPanel({
    id: 'campaign-overlap',
    component: 'campaign-overlap',
    title: 'Campaign Overlap',
    position: { referencePanel: evidence, direction: 'right' },
  });
}

// -- What should we do about it? — workflow + ioc top, summary below, evidence below
function buildWhatToDo(api: DockviewApi) {
  const workflow = api.addPanel({
    id: 'campaign-workflow',
    component: 'campaign-workflow',
    title: 'Workflow',
  });

  api.addPanel({
    id: 'campaign-ioc',
    component: 'campaign-ioc',
    title: 'Indicators of Compromise',
    position: { referencePanel: workflow, direction: 'right' },
  });

  const summary = api.addPanel({
    id: 'campaign-summary',
    component: 'campaign-summary',
    title: 'Campaign Summary',
    position: { referencePanel: workflow, direction: 'below' },
  });

  api.addPanel({
    id: 'campaign-evidence',
    component: 'campaign-evidence',
    title: 'Evidence Feed',
    position: { referencePanel: summary, direction: 'below' },
  });
}
