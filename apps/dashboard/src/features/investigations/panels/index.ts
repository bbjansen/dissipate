import { InvestigationListPanelWrapper } from './InvestigationListPanelWrapper';
import { InvestigationFiltersPanelWrapper } from './InvestigationFiltersPanelWrapper';
import { InvestigationStatsPanelWrapper } from './InvestigationStatsPanelWrapper';

export const investigationPanelComponents: Record<string, React.FC> = {
  'investigation-list': InvestigationListPanelWrapper,
  'investigation-filters': InvestigationFiltersPanelWrapper,
  'investigation-stats': InvestigationStatsPanelWrapper,
};
