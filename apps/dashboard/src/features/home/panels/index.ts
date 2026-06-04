import { KpiCardsPanel } from './kpi-cards-panel';
import { HomeInsightsPanel } from './insights-panel';
import { RiskMatrixPanel } from './risk-matrix-panel';
import { CollectorHealthPanel } from './collector-health-panel';
import { ThroughputPanel } from './throughput-panel';
import { ScoreDistributionPanel } from './score-distribution-panel';
import { CampaignHeatmapPanel } from './campaign-heatmap-panel';
import { TopSuspiciousPanel } from './top-suspicious-panel';
import { RecentAlertsPanel } from './recent-alerts-panel';
import { PersonalThreatCard } from './personal-threat-card';

// FinOps panels disabled — sysadmin tool, moved to Grafana.
// Preserved in features/llm-finops/ for enterprise white-label.

export const homePanelComponents: Record<string, React.FC> = {
  'kpi-cards': KpiCardsPanel,
  insights: HomeInsightsPanel,
  'risk-matrix': RiskMatrixPanel,
  'collector-health': CollectorHealthPanel,
  throughput: ThroughputPanel,
  'score-distribution': ScoreDistributionPanel,
  'campaign-heatmap': CampaignHeatmapPanel,
  'top-suspicious': TopSuspiciousPanel,
  'recent-alerts': RecentAlertsPanel,
  'personal-threat': PersonalThreatCard,
};
