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

export const SHIELD_PANELS: PanelDefinition[] = [
  {
    id: 'shield-status',
    title: 'Shield Status',
    description: 'Active/inactive indicator, version, tier, observation count',
    category: 'Status',
    icon: 'shield-check',
    size: 'small',
  },
  {
    id: 'shield-health',
    title: 'Feed Health',
    description: 'Health score gauge with trend indicator',
    category: 'Status',
    icon: 'heart-pulse',
    size: 'small',
  },
  {
    id: 'shield-insights',
    title: 'Shield Insights',
    description: 'Threats blocked, links intercepted, protection summary',
    category: 'Status',
    icon: 'lightbulb',
    size: 'small',
  },
  {
    id: 'shield-threats',
    title: 'Threat Feed',
    description: 'Real-time flagged items with severity and type',
    category: 'Threats',
    icon: 'siren',
    size: 'large',
  },
  {
    id: 'shield-accounts',
    title: 'Watchlist',
    description: 'Suspicious accounts sorted by risk score',
    category: 'Threats',
    icon: 'users',
    size: 'medium',
  },
  {
    id: 'shield-narratives',
    title: 'Narrative Exposure',
    description: 'Narratives in your feed with content type breakdown',
    category: 'Threats',
    icon: 'message-square',
    size: 'large',
  },
  {
    id: 'shield-filters',
    title: 'Filter Rules',
    description: 'Rule-based filter engine with wildcards and entity matching',
    category: 'Control',
    icon: 'filter',
    size: 'large',
  },
  {
    id: 'shield-notifications',
    title: 'Notifications',
    description: 'Configure alert types and severity thresholds',
    category: 'Control',
    icon: 'bell',
    size: 'medium',
  },
  {
    id: 'shield-platforms',
    title: 'Platform Breakdown',
    description: 'Observations by platform',
    category: 'Data',
    icon: 'pie-chart',
    size: 'small',
  },
  {
    id: 'shield-timeline',
    title: 'Observation Timeline',
    description: 'Collection activity over the last 24 hours',
    category: 'Data',
    icon: 'activity',
    size: 'large',
  },
  {
    id: 'shield-network',
    title: 'Network Mini',
    description: 'Ego network of accounts you interact with',
    category: 'Control',
    icon: 'share-2',
    size: 'large',
  },
  {
    id: 'shield-sources',
    title: 'Source Trust',
    description: 'Per-source trust ratings and override controls',
    category: 'Control',
    icon: 'database',
    size: 'medium',
  },
];

export const SHIELD_PRESETS: LayoutPresetDefinition[] = [
  {
    key: 'is-shield-protecting-me',
    name: 'Is Shield protecting me?',
    description: 'Status, health, insights and the data picture.',
    icon: 'shield-check',
    group: 'narrative',
  },
  {
    key: 'threats-coming-through',
    name: 'What threats are coming through?',
    description: 'Threat feed with watchlist, narratives and platforms.',
    icon: 'siren',
    group: 'narrative',
  },
  {
    key: 'data-picture',
    name: "What's the data picture?",
    description: 'Observation timeline with platform and health breakdowns.',
    icon: 'bar-chart-3',
    group: 'narrative',
  },
  {
    key: 'configure-and-control',
    name: 'Configure and control',
    description: 'Filter rules, notifications and the network mini graph.',
    icon: 'settings-2',
    group: 'narrative',
    requiredTier: 2,
  },
  {
    key: 'all-widgets',
    name: 'All Widgets',
    description: 'Every shield panel, no tabs.',
    icon: 'layout-grid',
    group: 'advanced',
  },
];

export const SHIELD_DEFAULT_PRESET = 'is-shield-protecting-me';

// Tier 1 (extension installed): all panels visible — Shield is the hook
export const guestPanels: string[] = [];

// Panels that require Tier 2+ (gated by TierGate, not AuthGate)
export const tier2Panels = [
  'shield-filters',
  'shield-notifications',
  'shield-network',
  'shield-sources',
];

export function buildShieldPreset(api: DockviewApi, key: string): void {
  switch (key) {
    case 'is-shield-protecting-me':
      return buildIsProtecting(api);
    case 'threats-coming-through':
      return buildThreatsComing(api);
    case 'data-picture':
      return buildDataPicture(api);
    case 'configure-and-control':
      return buildConfigure(api);
    case 'all-widgets':
      return buildAllWidgets(api, SHIELD_PANELS);
    default:
      return buildIsProtecting(api);
  }
}

// -- Is Shield protecting me? — status strip + 3-up small row + timeline/narratives row
function buildIsProtecting(api: DockviewApi) {
  const status = api.addPanel({
    id: 'shield-status',
    component: 'shield-status',
    title: 'Shield Status',
  });
  const health = api.addPanel({
    id: 'shield-health',
    component: 'shield-health',
    title: 'Feed Health',
    position: { referencePanel: status, direction: 'below' },
  });
  api.addPanel({
    id: 'shield-insights',
    component: 'shield-insights',
    title: 'Shield Insights',
    position: { referencePanel: health, direction: 'right' },
  });
  api.addPanel({
    id: 'shield-platforms',
    component: 'shield-platforms',
    title: 'Platform Breakdown',
    position: { referencePanel: health, direction: 'right' },
  });
  const timeline = api.addPanel({
    id: 'shield-timeline',
    component: 'shield-timeline',
    title: 'Observation Timeline',
    position: { referencePanel: health, direction: 'below' },
  });
  api.addPanel({
    id: 'shield-narratives',
    component: 'shield-narratives',
    title: 'Narrative Exposure',
    position: { referencePanel: timeline, direction: 'right' },
  });
}

// -- Threats coming through — threats hero, accounts + narratives + platforms right
function buildThreatsComing(api: DockviewApi) {
  const threats = api.addPanel({
    id: 'shield-threats',
    component: 'shield-threats',
    title: 'Threat Feed',
  });
  const accounts = api.addPanel({
    id: 'shield-accounts',
    component: 'shield-accounts',
    title: 'Watchlist',
    position: { referencePanel: threats, direction: 'right' },
  });
  api.addPanel({
    id: 'shield-narratives',
    component: 'shield-narratives',
    title: 'Narrative Exposure',
    position: { referencePanel: accounts, direction: 'below' },
  });
  api.addPanel({
    id: 'shield-platforms',
    component: 'shield-platforms',
    title: 'Platform Breakdown',
    position: { referencePanel: accounts, direction: 'below' },
  });
}

// -- Data picture — status strip + timeline hero + small breakdowns right
function buildDataPicture(api: DockviewApi) {
  const status = api.addPanel({
    id: 'shield-status',
    component: 'shield-status',
    title: 'Shield Status',
  });
  const timeline = api.addPanel({
    id: 'shield-timeline',
    component: 'shield-timeline',
    title: 'Observation Timeline',
    position: { referencePanel: status, direction: 'below' },
  });
  const platforms = api.addPanel({
    id: 'shield-platforms',
    component: 'shield-platforms',
    title: 'Platform Breakdown',
    position: { referencePanel: timeline, direction: 'right' },
  });
  api.addPanel({
    id: 'shield-health',
    component: 'shield-health',
    title: 'Feed Health',
    position: { referencePanel: platforms, direction: 'below' },
  });
  api.addPanel({
    id: 'shield-insights',
    component: 'shield-insights',
    title: 'Shield Insights',
    position: { referencePanel: platforms, direction: 'below' },
  });
}

// -- Configure and control (Tier 2+) — filters hero, notifications + network + status right
function buildConfigure(api: DockviewApi) {
  const filters = api.addPanel({
    id: 'shield-filters',
    component: 'shield-filters',
    title: 'Filter Rules',
  });
  const notif = api.addPanel({
    id: 'shield-notifications',
    component: 'shield-notifications',
    title: 'Notifications',
    position: { referencePanel: filters, direction: 'right' },
  });
  api.addPanel({
    id: 'shield-network',
    component: 'shield-network',
    title: 'Network Mini',
    position: { referencePanel: notif, direction: 'below' },
  });
  api.addPanel({
    id: 'shield-status',
    component: 'shield-status',
    title: 'Shield Status',
    position: { referencePanel: notif, direction: 'below' },
  });
}
