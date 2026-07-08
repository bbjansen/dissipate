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

export const ACCOUNT_DETAIL_PANELS: PanelDefinition[] = [
  {
    id: 'threat-profile',
    title: 'Threat Profile',
    description: 'Classification, risk level, and behavioral indicators',
    category: 'Assessment',
    icon: 'shield-alert',
    size: 'medium',
  },
  {
    id: 'score-card',
    title: 'Score Card',
    description: 'Automation and coordination gauges with account metadata',
    category: 'Assessment',
    icon: 'gauge',
    size: 'small',
  },
  {
    id: 'activity-calendar',
    title: 'Activity Calendar',
    description: '90-day activity heatmap with observation density',
    category: 'Behavior',
    icon: 'calendar-days',
    size: 'medium',
  },
  {
    id: 'score-history',
    title: 'Score History',
    description: 'Time-series chart of automation and coordination scores',
    category: 'Behavior',
    icon: 'trending-up',
    size: 'large',
  },
  {
    id: 'posting-pattern',
    title: 'Posting Pattern',
    description: 'Hourly posting distribution with off-hours detection',
    category: 'Behavior',
    icon: 'clock',
    size: 'medium',
  },
  {
    id: 'campaign-list',
    title: 'Campaigns',
    description: 'Campaign memberships with status and coordination scores',
    category: 'Intelligence',
    icon: 'flag',
    size: 'medium',
  },
  {
    id: 'observation-timeline',
    title: 'Observations',
    description: 'Chronological observation feed with expandable details',
    category: 'Intelligence',
    icon: 'list',
    size: 'large',
  },
  {
    id: 'edge-list',
    title: 'Connected Accounts',
    description: 'Edge list with peer accounts, types, and weights',
    category: 'Network',
    icon: 'users',
    size: 'medium',
  },
  {
    id: 'entity-panel',
    title: 'Entities',
    description: 'Extracted entity mentions with frequency bars',
    category: 'Content',
    icon: 'tag',
    size: 'medium',
  },
  {
    id: 'network-mini',
    title: 'Network Neighborhood',
    description: 'Local graph visualization of connected accounts',
    category: 'Network',
    icon: 'share-2',
    size: 'large',
  },
  {
    id: 'demographic-profile',
    title: 'Demographic Profile',
    description: 'Aggregated demographic signals from account observations',
    category: 'Behavior',
    icon: 'pie-chart',
    size: 'medium',
  },
  {
    id: 'behavior-fingerprint',
    title: 'Behavior Fingerprint',
    description: 'Radar chart of behavioral scores and activity metrics',
    category: 'Behavior',
    icon: 'radar',
    size: 'medium',
  },
  {
    id: 'narrative-breakdown',
    title: 'Narrative Breakdown',
    description: 'Distribution of narrative categories across observations',
    category: 'Content',
    icon: 'message-square',
    size: 'medium',
  },
  {
    id: 'tactic-usage',
    title: 'Tactic Usage',
    description: 'Top manipulation tactics used in account observations',
    category: 'Content',
    icon: 'crosshair',
    size: 'medium',
  },
  {
    id: 'tone-sentiment',
    title: 'Tone & Sentiment',
    description: 'Sentiment, emotional valence, threat level, and tone labels',
    category: 'Content',
    icon: 'message-circle',
    size: 'medium',
  },
  {
    id: 'language-profile',
    title: 'Language Profile',
    description: 'Top languages used across account observations',
    category: 'Content',
    icon: 'languages',
    size: 'small',
  },
  {
    id: 'hashtag-cloud',
    title: 'Hashtag Cloud',
    description: 'Frequency-weighted cloud of hashtags from observations',
    category: 'Content',
    icon: 'hash',
    size: 'medium',
  },
  {
    id: 'engagement-chart',
    title: 'Engagement Chart',
    description: 'Multi-line engagement metrics over time',
    category: 'Behavior',
    icon: 'activity',
    size: 'large',
  },
  {
    id: 'coordination-network',
    title: 'Coordination Network',
    description: 'Top coordinated neighbor accounts by edge weight',
    category: 'Network',
    icon: 'network',
    size: 'large',
  },
  {
    id: 'risk-timeline',
    title: 'Risk Timeline',
    description: 'Combined score history and observation events on a single timeline',
    category: 'Assessment',
    icon: 'history',
    size: 'large',
  },
];

// ---------------------------------------------------------------------------
// Layout presets
// ---------------------------------------------------------------------------

export const ACCOUNT_DETAIL_PRESETS: LayoutPresetDefinition[] = [
  {
    key: 'is-this-a-threat',
    name: 'Is this account a threat?',
    description: 'Threat profile, scores, posting pattern and behavior fingerprint.',
    icon: 'shield-alert',
    group: 'narrative',
  },
  {
    key: 'who-they-coordinate-with',
    name: 'Who are they coordinating with?',
    description: 'Coordination network with edge list, campaigns and local graph.',
    icon: 'users',
    group: 'narrative',
  },
  {
    key: 'what-they-amplify',
    name: 'What are they amplifying?',
    description: 'Narratives, tactics, hashtags and observation timeline.',
    icon: 'megaphone',
    group: 'narrative',
  },
  {
    key: 'how-they-evolved',
    name: 'How have they evolved over time?',
    description: 'Score history, engagement, activity calendar and observations.',
    icon: 'trending-up',
    group: 'narrative',
  },
  {
    key: 'all-widgets',
    name: 'All Widgets',
    description: 'Every account panel, no tabs.',
    icon: 'layout-grid',
    group: 'advanced',
  },
];

export const ACCOUNT_DETAIL_DEFAULT_PRESET = 'is-this-a-threat';

// ---------------------------------------------------------------------------
// Preset builders
// ---------------------------------------------------------------------------

export function buildAccountDetailPreset(api: DockviewApi, presetKey: string) {
  switch (presetKey) {
    case 'is-this-a-threat':
      return buildIsThisAThreat(api);
    case 'who-they-coordinate-with':
      return buildWhoCoordinate(api);
    case 'what-they-amplify':
      return buildWhatAmplify(api);
    case 'how-they-evolved':
      return buildHowEvolved(api);
    case 'all-widgets':
      return buildAllWidgets(api, ACCOUNT_DETAIL_PANELS);
    default:
      return buildIsThisAThreat(api);
  }
}

// -- Is this account a threat? — threat-profile + score-card top, posting-pattern
//    below with behavior-fingerprint tabbed
function buildIsThisAThreat(api: DockviewApi) {
  const threat = api.addPanel({
    id: 'threat-profile',
    component: 'threat-profile',
    title: 'Threat Profile',
  });

  api.addPanel({
    id: 'score-card',
    component: 'score-card',
    title: 'Score Card',
    position: { referencePanel: threat, direction: 'right' },
  });

  const posting = api.addPanel({
    id: 'posting-pattern',
    component: 'posting-pattern',
    title: 'Posting Pattern',
    position: { referencePanel: threat, direction: 'below' },
  });

  api.addPanel({
    id: 'behavior-fingerprint',
    component: 'behavior-fingerprint',
    title: 'Behavior Fingerprint',
    position: { referencePanel: posting, direction: 'within' },
    inactive: true,
  });
}

// -- Who are they coordinating with? — coordination-network hero, edge-list
//    below with campaign-list tabbed, network-mini right of edge-list
function buildWhoCoordinate(api: DockviewApi) {
  const coord = api.addPanel({
    id: 'coordination-network',
    component: 'coordination-network',
    title: 'Coordination Network',
  });

  const edges = api.addPanel({
    id: 'edge-list',
    component: 'edge-list',
    title: 'Connected Accounts',
    position: { referencePanel: coord, direction: 'below' },
  });

  api.addPanel({
    id: 'campaign-list',
    component: 'campaign-list',
    title: 'Campaigns',
    position: { referencePanel: edges, direction: 'within' },
    inactive: true,
  });

  api.addPanel({
    id: 'network-mini',
    component: 'network-mini',
    title: 'Network Neighborhood',
    position: { referencePanel: edges, direction: 'right' },
  });
}

// -- What are they amplifying? — 2×2 grid: narrative-breakdown + tactic-usage top,
//    hashtag-cloud + observation-timeline bottom
function buildWhatAmplify(api: DockviewApi) {
  const narrative = api.addPanel({
    id: 'narrative-breakdown',
    component: 'narrative-breakdown',
    title: 'Narrative Breakdown',
  });

  const tactic = api.addPanel({
    id: 'tactic-usage',
    component: 'tactic-usage',
    title: 'Tactic Usage',
    position: { referencePanel: narrative, direction: 'right' },
  });

  api.addPanel({
    id: 'tone-sentiment',
    component: 'tone-sentiment',
    title: 'Tone & Sentiment',
    position: { referencePanel: tactic, direction: 'within' },
    inactive: true,
  });

  const hashtag = api.addPanel({
    id: 'hashtag-cloud',
    component: 'hashtag-cloud',
    title: 'Hashtag Cloud',
    position: { referencePanel: narrative, direction: 'below' },
  });

  api.addPanel({
    id: 'observation-timeline',
    component: 'observation-timeline',
    title: 'Observations',
    position: { referencePanel: hashtag, direction: 'right' },
  });
}

// -- How have they evolved over time? — score-history top, engagement-chart below,
//    activity-calendar below engagement with observation-timeline tabbed
function buildHowEvolved(api: DockviewApi) {
  const score = api.addPanel({
    id: 'score-history',
    component: 'score-history',
    title: 'Score History',
  });

  const engagement = api.addPanel({
    id: 'engagement-chart',
    component: 'engagement-chart',
    title: 'Engagement Chart',
    position: { referencePanel: score, direction: 'below' },
  });

  const calendar = api.addPanel({
    id: 'activity-calendar',
    component: 'activity-calendar',
    title: 'Activity Calendar',
    position: { referencePanel: engagement, direction: 'below' },
  });

  api.addPanel({
    id: 'observation-timeline',
    component: 'observation-timeline',
    title: 'Observations',
    position: { referencePanel: calendar, direction: 'within' },
    inactive: true,
  });
}
