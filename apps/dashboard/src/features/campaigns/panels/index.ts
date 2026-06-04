import { CampaignListPanel } from './campaign-list-panel';
import { CampaignFiltersPanel } from './campaign-filters-panel';
import { CampaignBubblesPanel } from './campaign-bubbles-panel';
import { CampaignTacticMatrixPanel } from './campaign-tactic-matrix-panel';
import { CampaignCoordinationRadarPanel } from './campaign-coordination-radar-panel';
import { DeepAnalysisPanelWrapper } from './deep-analysis-panel';

export const campaignPanelComponents: Record<string, React.FC> = {
  'campaign-filters': CampaignFiltersPanel,
  'campaign-list': CampaignListPanel,
  'campaign-bubbles': CampaignBubblesPanel,
  'campaign-tactic-matrix': CampaignTacticMatrixPanel,
  'campaign-coordination-radar': CampaignCoordinationRadarPanel,
  'campaign-deep-analysis': DeepAnalysisPanelWrapper,
};
