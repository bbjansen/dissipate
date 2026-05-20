import { ShieldStatusPanel } from './ShieldStatusPanel';
import { FeedHealthPanel } from './FeedHealthPanel';
import { ShieldInsightsPanel } from './ShieldInsightsPanel';
import { ThreatFeedPanel } from './ThreatFeedPanel';
import { WatchlistPanel } from './WatchlistPanel';
import { NarrativeExposurePanel } from './NarrativeExposurePanel';
import { FilterRulesPanel } from './FilterRulesPanel';
import { NotificationsPanel } from './NotificationsPanel';
import { PlatformBreakdownPanel } from './PlatformBreakdownPanel';
import { ObservationTimelinePanel } from './ObservationTimelinePanel';
import { NetworkMiniPanel } from './NetworkMiniPanel';
import { SourceAnalysisPanel } from './SourceAnalysisPanel';

export const shieldPanelComponents: Record<string, React.FC> = {
  'shield-status': ShieldStatusPanel,
  'shield-health': FeedHealthPanel,
  'shield-insights': ShieldInsightsPanel,
  'shield-threats': ThreatFeedPanel,
  'shield-accounts': WatchlistPanel,
  'shield-narratives': NarrativeExposurePanel,
  'shield-filters': FilterRulesPanel,
  'shield-notifications': NotificationsPanel,
  'shield-platforms': PlatformBreakdownPanel,
  'shield-timeline': ObservationTimelinePanel,
  'shield-network': NetworkMiniPanel,
  'shield-sources': SourceAnalysisPanel,
};
