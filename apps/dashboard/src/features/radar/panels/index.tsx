import { RadarSummaryPanel } from './RadarSummaryPanel';
import { RadarWatchlistPanel } from './RadarWatchlistPanel';
import { RadarAlertFeedPanel } from './RadarAlertFeedPanel';
import { RadarTrendChartPanel } from './RadarTrendChartPanel';

export const radarPanelComponents: Record<string, React.FC> = {
  'radar-summary': RadarSummaryPanel,
  'radar-watchlists': RadarWatchlistPanel,
  'radar-alerts': RadarAlertFeedPanel,
  'radar-trends': RadarTrendChartPanel,
};
