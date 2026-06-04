import { RadarSummaryPanel } from './radar-summary-panel';
import { RadarWatchlistPanel } from './radar-watchlist-panel';
import { RadarAlertFeedPanel } from './radar-alert-feed-panel';
import { RadarTrendChartPanel } from './radar-trend-chart-panel';
import { RadarNetworkHealthPanel } from './radar-network-health-panel';
import { RadarQuarantinePanel } from './radar-quarantine-panel';
import { RadarScanStatusPanel } from './radar-scan-status-panel';
import { RadarScanHistoryPanel } from './radar-scan-history-panel';

export const radarPanelComponents: Record<string, React.FC> = {
  'radar-summary': RadarSummaryPanel,
  'radar-watchlists': RadarWatchlistPanel,
  'radar-alerts': RadarAlertFeedPanel,
  'radar-trends': RadarTrendChartPanel,
  'radar-network-health': RadarNetworkHealthPanel,
  'radar-quarantine': RadarQuarantinePanel,
  'radar-scan-status': RadarScanStatusPanel,
  'radar-scan-history': RadarScanHistoryPanel,
};
