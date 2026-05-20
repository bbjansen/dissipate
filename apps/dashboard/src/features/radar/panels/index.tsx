import { RadarSummaryPanel } from './RadarSummaryPanel';
import { RadarWatchlistPanel } from './RadarWatchlistPanel';
import { RadarAlertFeedPanel } from './RadarAlertFeedPanel';
import { RadarTrendChartPanel } from './RadarTrendChartPanel';
import { RadarScanStatusPanel } from './RadarScanStatusPanel';
import { RadarQuarantinePanel } from './RadarQuarantinePanel';
import { RadarNetworkHealthPanel } from './RadarNetworkHealthPanel';
import { RadarScanHistoryPanel } from './RadarScanHistoryPanel';

export const radarPanelComponents: Record<string, React.FC> = {
  'radar-summary': RadarSummaryPanel,
  'radar-watchlists': RadarWatchlistPanel,
  'radar-alerts': RadarAlertFeedPanel,
  'radar-trends': RadarTrendChartPanel,
  'radar-scan-status': RadarScanStatusPanel,
  'radar-quarantine': RadarQuarantinePanel,
  'radar-network-health': RadarNetworkHealthPanel,
  'radar-scan-history': RadarScanHistoryPanel,
};
