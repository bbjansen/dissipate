import { CampaignListPanel } from './CampaignListPanel';
import { CampaignFiltersPanel } from './CampaignFiltersPanel';
import { CampaignBubblesPanel } from './CampaignBubblesPanel';
import { CampaignTacticMatrixPanel } from './CampaignTacticMatrixPanel';
import { CampaignCoordinationRadarPanel } from './CampaignCoordinationRadarPanel';
import { DeepAnalysisPanelWrapper } from './DeepAnalysisPanel';

export const campaignPanelComponents: Record<string, React.FC> = {
  'campaign-filters': CampaignFiltersPanel,
  'campaign-list': CampaignListPanel,
  'campaign-bubbles': CampaignBubblesPanel,
  'campaign-tactic-matrix': CampaignTacticMatrixPanel,
  'campaign-coordination-radar': CampaignCoordinationRadarPanel,
  'campaign-deep-analysis': DeepAnalysisPanelWrapper,
};
