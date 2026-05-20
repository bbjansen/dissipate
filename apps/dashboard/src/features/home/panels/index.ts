import { KpiCardsPanel } from './KpiCardsPanel'
import { HomeInsightsPanel } from './InsightsPanel'
import { RiskMatrixPanel } from './RiskMatrixPanel'
import { CollectorHealthPanel } from './CollectorHealthPanel'
import { ThroughputPanel } from './ThroughputPanel'
import { ScoreDistributionPanel } from './ScoreDistributionPanel'
import { CampaignHeatmapPanel } from './CampaignHeatmapPanel'
import { TopSuspiciousPanel } from './TopSuspiciousPanel'
import { RecentAlertsPanel } from './RecentAlertsPanel'
import { LlmCostKpiPanel } from './LlmCostKpiPanel'
import { LlmTokenKpiPanel } from './LlmTokenKpiPanel'
import { LlmCacheKpiPanel } from './LlmCacheKpiPanel'
import { LlmCostTimelinePanel } from './LlmCostTimelinePanel'
import { LlmModelDistributionPanel } from './LlmModelDistributionPanel'
import { LlmModelPerformancePanel } from './LlmModelPerformancePanel'
import { LlmCostByTierPanel } from './LlmCostByTierPanel'
import { PersonalThreatCard } from './PersonalThreatCard'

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
  'llm-cost-kpi': LlmCostKpiPanel,
  'llm-token-kpi': LlmTokenKpiPanel,
  'llm-cache-kpi': LlmCacheKpiPanel,
  'llm-cost-timeline': LlmCostTimelinePanel,
  'llm-model-distribution': LlmModelDistributionPanel,
  'llm-model-performance': LlmModelPerformancePanel,
  'llm-cost-by-tier': LlmCostByTierPanel,
  'personal-threat': PersonalThreatCard,
}
