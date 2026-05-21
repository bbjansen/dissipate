import { RadarSummaryPanel } from './RadarSummaryPanel';
import { RadarWatchlistPanel } from './RadarWatchlistPanel';
import { RadarAlertFeedPanel } from './RadarAlertFeedPanel';
import { RadarTrendChartPanel } from './RadarTrendChartPanel';
import { RadarNetworkHealthPanel } from './RadarNetworkHealthPanel';
import { RadarQuarantinePanel } from './RadarQuarantinePanel';
import { RadarScanStatusPanel } from './RadarScanStatusPanel';
import { RadarScanHistoryPanel } from './RadarScanHistoryPanel';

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
