import { InvestigationListPanelWrapper } from './investigation-list-panel-wrapper';
import { InvestigationFiltersPanelWrapper } from './investigation-filters-panel-wrapper';
import { InvestigationStatsPanelWrapper } from './investigation-stats-panel-wrapper';

export const investigationPanelComponents: Record<string, React.FC> = {
  'investigation-list': InvestigationListPanelWrapper,
  'investigation-filters': InvestigationFiltersPanelWrapper,
  'investigation-stats': InvestigationStatsPanelWrapper,
};
