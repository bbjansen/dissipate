import { ShieldStatusPanel } from './shield-status-panel';
import { FeedHealthPanel } from './feed-health-panel';
import { ShieldInsightsPanel } from './shield-insights-panel';
import { ThreatFeedPanel } from './threat-feed-panel';
import { WatchlistPanel } from './watchlist-panel';
import { NarrativeExposurePanel } from './narrative-exposure-panel';
import { FilterRulesPanel } from './filter-rules-panel';
import { NotificationsPanel } from './notifications-panel';
import { PlatformBreakdownPanel } from './platform-breakdown-panel';
import { ObservationTimelinePanel } from './observation-timeline-panel';
import { NetworkMiniPanel } from './network-mini-panel';
import { SourceAnalysisPanel } from './source-analysis-panel';
import { TierGate } from '../components/tier-gate';

// Tier 1 panels — available to all extension users
const tier1 = {
  'shield-status': ShieldStatusPanel,
  'shield-health': FeedHealthPanel,
  'shield-insights': ShieldInsightsPanel,
  'shield-threats': ThreatFeedPanel,
  'shield-accounts': WatchlistPanel,
  'shield-narratives': NarrativeExposurePanel,
  'shield-platforms': PlatformBreakdownPanel,
  'shield-timeline': ObservationTimelinePanel,
};

// Tier 2 panels — wrapped with TierGate
function withTierGate(Component: React.FC, feature: string, description: string): React.FC {
  return function TierGated() {
    return (
      <TierGate minTier={2} feature={feature} description={description}>
        <Component />
      </TierGate>
    );
  };
}

const tier2 = {
  'shield-filters': withTierGate(
    FilterRulesPanel,
    'Filter Rules',
    'Configure auto-hide rules for spam, bots, and scams'
  ),
  'shield-notifications': withTierGate(
    NotificationsPanel,
    'Notifications',
    'Set alert types and severity thresholds'
  ),
  'shield-network': withTierGate(
    NetworkMiniPanel,
    'Network Mini',
    'Visualize your ego network of tracked accounts'
  ),
  'shield-sources': withTierGate(
    SourceAnalysisPanel,
    'Source Analysis',
    'Detect bot posting clients and unusual sources'
  ),
};

export const shieldPanelComponents: Record<string, React.FC> = {
  ...tier1,
  ...tier2,
};
