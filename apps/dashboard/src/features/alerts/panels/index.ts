import { AlertFeedPanel } from './AlertFeedPanel';
import { AlertStatsPanel } from './AlertStatsPanel';
import { AlertTimelinePanel } from './AlertTimelinePanel';
import { AlertFiltersPanel } from './AlertFiltersPanel';
import { AlertResponsePanel } from './AlertResponsePanel';
import { AlertGeographicPanel } from './AlertGeographicPanel';

export const alertPanelComponents: Record<string, React.FC> = {
  'alert-feed': AlertFeedPanel,
  'alert-stats': AlertStatsPanel,
  'alert-timeline': AlertTimelinePanel,
  'alert-filters': AlertFiltersPanel,
  'alert-response': AlertResponsePanel,
  'alert-geographic': AlertGeographicPanel,
};
