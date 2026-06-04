import { KpiCardsPanel } from './KpiCardsPanel';
import { HomeInsightsPanel } from './InsightsPanel';
import { RiskMatrixPanel } from './RiskMatrixPanel';
import { CollectorHealthPanel } from './CollectorHealthPanel';
import { ThroughputPanel } from './ThroughputPanel';
import { ScoreDistributionPanel } from './ScoreDistributionPanel';
import { CampaignHeatmapPanel } from './CampaignHeatmapPanel';
import { TopSuspiciousPanel } from './TopSuspiciousPanel';
import { RecentAlertsPanel } from './RecentAlertsPanel';
import { PersonalThreatCard } from './PersonalThreatCard';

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
