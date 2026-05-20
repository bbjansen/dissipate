import type { DockviewApi } from 'dockview-react';
import type { PanelDefinition, LayoutPresetDefinition } from '@/shared/components/DockviewWorkspace';

export const SHIELD_PANELS: PanelDefinition[] = [
  {
    id: 'shield-status',
    title: 'Shield Status',
    description: 'Active/inactive indicator, version, tier, observation count',
    category: 'Overview',
    icon: 'M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z',
  },
  {
    id: 'shield-health',
    title: 'Feed Health',
    description: 'Health score gauge with trend indicator',
    category: 'Overview',
    icon: 'M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z',
  },
  {
    id: 'shield-insights',
    title: 'Shield Insights',
    description: 'Threats blocked, links intercepted, protection summary',
    category: 'Overview',
    icon: 'M3.75 3v11.25A2.25 2.25 0 006 16.5h2.25M3.75 3h-1.5m1.5 0h16.5m0 0h1.5m-1.5 0v11.25A2.25 2.25 0 0118 16.5h-2.25m-7.5 0h7.5m-7.5 0l-1 3m8.5-3l1 3m0 0l.5 1.5m-.5-1.5h-9.5m0 0l-.5 1.5',
  },
  {
    id: 'shield-threats',
    title: 'Threat Feed',
    description: 'Real-time flagged items with severity and type',
    category: 'Threats',
    icon: 'M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126z',
  },
  {
    id: 'shield-accounts',
    title: 'Watchlist',
    description: 'Suspicious accounts sorted by risk score',
    category: 'Threats',
    icon: 'M18 18.72a9.094 9.094 0 003.741-.479 3 3 0 00-4.682-2.72m.94 3.198l.001.031c0 .225-.012.447-.037.666A11.944 11.944 0 0112 21c-2.17 0-4.207-.576-5.963-1.584A6.062 6.062 0 016 18.719m12 0a5.971 5.971 0 00-.941-3.197m0 0A5.995 5.995 0 0012 12.75a5.995 5.995 0 00-5.058 2.772m0 0a3 3 0 00-4.681 2.72 8.986 8.986 0 003.74.477m.94-3.197a5.971 5.971 0 00-.94 3.197M15 6.75a3 3 0 11-6 0 3 3 0 016 0zm6 3a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0zm-13.5 0a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0z',
  },
  {
    id: 'shield-narratives',
    title: 'Narrative Exposure',
    description: 'Narratives in your feed with content type breakdown',
    category: 'Analysis',
    icon: 'M12 7.5h1.5m-1.5 3h1.5m-7.5 3h7.5m-7.5 3h7.5m3-9h3.375c.621 0 1.125.504 1.125 1.125V18a2.25 2.25 0 01-2.25 2.25M16.5 7.5V18a2.25 2.25 0 002.25 2.25M16.5 7.5V4.875c0-.621-.504-1.125-1.125-1.125H4.125C3.504 3.75 3 4.254 3 4.875V18a2.25 2.25 0 002.25 2.25h13.5M6 7.5h3v3H6v-3z',
  },
  {
    id: 'shield-filters',
    title: 'Filter Rules',
    description: 'Rule-based filter engine with wildcards and entity matching',
    category: 'Settings',
    icon: 'M12 3c2.755 0 5.455.232 8.083.678.533.09.917.556.917 1.096v1.044a2.25 2.25 0 01-.659 1.591l-5.432 5.432a2.25 2.25 0 00-.659 1.591v2.927a2.25 2.25 0 01-1.244 2.013L9.75 21v-6.568a2.25 2.25 0 00-.659-1.591L3.659 7.409A2.25 2.25 0 013 5.818V4.774c0-.54.384-1.006.917-1.096A48.32 48.32 0 0112 3z',
  },
  {
    id: 'shield-notifications',
    title: 'Notifications',
    description: 'Configure alert types and severity thresholds',
    category: 'Settings',
    icon: 'M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0',
  },
  {
    id: 'shield-platforms',
    title: 'Platform Breakdown',
    description: 'Observations by platform',
    category: 'Analysis',
    icon: 'M10.5 6a7.5 7.5 0 107.5 7.5h-7.5V6z',
  },
  {
    id: 'shield-timeline',
    title: 'Observation Timeline',
    description: 'Collection activity over the last 24 hours',
    category: 'Analysis',
    icon: 'M2.25 18L9 11.25l4.306 4.307a11.95 11.95 0 015.814-5.519l2.74-1.22m0 0l-5.94-2.28m5.94 2.28l-2.28 5.941',
  },
  {
    id: 'shield-network',
    title: 'Network Mini',
    description: 'Ego network of accounts you interact with',
    category: 'Analysis',
    icon: 'M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1',
  },
  {
    id: 'shield-sources',
    title: 'Source Analysis',
    description: 'Breakdown by posting client — bot detection signal',
    category: 'Analysis',
    icon: 'M17.25 6.75L22.5 12l-5.25 5.25m-10.5 0L1.5 12l5.25-5.25m7.5-3l-4.5 16.5',
  },
];

export const SHIELD_PRESETS: LayoutPresetDefinition[] = [
  {
    key: 'control-panel',
    name: 'Control Panel',
    description: 'Security dashboard with status, threats, and controls',
    icon: 'M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z',
  },
  {
    key: 'analyst',
    name: 'Analyst',
    description: 'Data-dense layout with all analysis panels',
    icon: 'M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m5.231 13.481L15 17.25m-4.5-15H5.625c-.621 0-1.125.504-1.125 1.125v16.5c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9zm3.75 11.625a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z',
  },
  {
    key: 'minimal',
    name: 'Minimal',
    description: 'Quick glance — status, health, and threats only',
    icon: 'M3.75 9h16.5m-16.5 6.75h16.5',
  },
];

export function buildShieldPreset(api: DockviewApi, key: string): void {
  switch (key) {
    case 'control-panel': return buildControlPanel(api);
    case 'analyst': return buildAnalyst(api);
    case 'minimal': return buildMinimal(api);
    default: return buildControlPanel(api);
  }
}

function buildControlPanel(api: DockviewApi) {
  // Top row: Status + Health + Insights
  const status = api.addPanel({
    id: 'shield-status', component: 'shield-status', title: 'Shield Status',
  });
  const health = api.addPanel({
    id: 'shield-health', component: 'shield-health', title: 'Feed Health',
    position: { referencePanel: status, direction: 'right' },
  });
  api.addPanel({
    id: 'shield-insights', component: 'shield-insights', title: 'Shield Insights',
    position: { referencePanel: health, direction: 'right' },
  });

  // Middle row: Threat Feed (60%) + Watchlist (40%)
  const threats = api.addPanel({
    id: 'shield-threats', component: 'shield-threats', title: 'Threat Feed',
    position: { referencePanel: status, direction: 'below' },
  });
  api.addPanel({
    id: 'shield-accounts', component: 'shield-accounts', title: 'Watchlist',
    position: { referencePanel: threats, direction: 'right' },
  });

  // Bottom row: Filter Rules (60%) + Notifications (40%)
  const filters = api.addPanel({
    id: 'shield-filters', component: 'shield-filters', title: 'Filter Rules',
    position: { referencePanel: threats, direction: 'below' },
  });
  api.addPanel({
    id: 'shield-notifications', component: 'shield-notifications', title: 'Notifications',
    position: { referencePanel: filters, direction: 'right' },
  });
}

function buildAnalyst(api: DockviewApi) {
  // Top row: Status + Health + Insights + Sources
  const status = api.addPanel({
    id: 'shield-status', component: 'shield-status', title: 'Shield Status',
  });
  const health = api.addPanel({
    id: 'shield-health', component: 'shield-health', title: 'Feed Health',
    position: { referencePanel: status, direction: 'right' },
  });
  const insights = api.addPanel({
    id: 'shield-insights', component: 'shield-insights', title: 'Shield Insights',
    position: { referencePanel: health, direction: 'right' },
  });
  api.addPanel({
    id: 'shield-sources', component: 'shield-sources', title: 'Source Analysis',
    position: { referencePanel: insights, direction: 'right' },
  });

  // Middle row: Threats (50%) + Watchlist (50%)
  const threats = api.addPanel({
    id: 'shield-threats', component: 'shield-threats', title: 'Threat Feed',
    position: { referencePanel: status, direction: 'below' },
  });
  api.addPanel({
    id: 'shield-accounts', component: 'shield-accounts', title: 'Watchlist',
    position: { referencePanel: threats, direction: 'right' },
  });

  // Bottom left: Narratives + Network (tabbed)
  const narratives = api.addPanel({
    id: 'shield-narratives', component: 'shield-narratives', title: 'Narrative Exposure',
    position: { referencePanel: threats, direction: 'below' },
  });
  api.addPanel({
    id: 'shield-network', component: 'shield-network', title: 'Network Mini',
    position: { referencePanel: narratives, direction: 'within' },
    inactive: true,
  });

  // Bottom right: Timeline + Platforms (tabbed)
  const timeline = api.addPanel({
    id: 'shield-timeline', component: 'shield-timeline', title: 'Observation Timeline',
    position: { referencePanel: narratives, direction: 'right' },
  });
  api.addPanel({
    id: 'shield-platforms', component: 'shield-platforms', title: 'Platform Breakdown',
    position: { referencePanel: timeline, direction: 'within' },
    inactive: true,
  });
}

function buildMinimal(api: DockviewApi) {
  // Top: Status + Health side by side
  const status = api.addPanel({
    id: 'shield-status', component: 'shield-status', title: 'Shield Status',
  });
  api.addPanel({
    id: 'shield-health', component: 'shield-health', title: 'Feed Health',
    position: { referencePanel: status, direction: 'right' },
  });

  // Bottom: Threat Feed full width
  api.addPanel({
    id: 'shield-threats', component: 'shield-threats', title: 'Threat Feed',
    position: { referencePanel: status, direction: 'below' },
  });
}

// Tier 1 (extension installed): all panels visible — Shield is the hook
export const guestPanels: string[] = [];  // No AuthGate gating — Shield uses TierGate instead

// Panels that require Tier 2+ (gated by TierGate, not AuthGate)
export const tier2Panels = [
  'shield-filters', 'shield-notifications', 'shield-network', 'shield-sources',
];
