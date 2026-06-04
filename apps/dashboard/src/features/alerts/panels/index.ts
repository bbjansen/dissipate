import { AlertFeedPanel } from './alert-feed-panel';
import { AlertStatsPanel } from './alert-stats-panel';
import { AlertTimelinePanel } from './alert-timeline-panel';
import { AlertFiltersPanel } from './alert-filters-panel';
import { AlertResponsePanel } from './alert-response-panel';
import { AlertGeographicPanel } from './alert-geographic-panel';

export const alertPanelComponents: Record<string, React.FC> = {
  'alert-feed': AlertFeedPanel,
  'alert-stats': AlertStatsPanel,
  'alert-timeline': AlertTimelinePanel,
  'alert-filters': AlertFiltersPanel,
  'alert-response': AlertResponsePanel,
  'alert-geographic': AlertGeographicPanel,
};
