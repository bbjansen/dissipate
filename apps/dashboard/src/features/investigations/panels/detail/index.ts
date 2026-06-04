import type { IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { EvidenceBoardPanelWrapper } from './EvidenceBoardPanelWrapper';
import { InvestigationNotesPanelWrapper } from './InvestigationNotesPanelWrapper';
import { InvestigationTimelinePanelWrapper } from './InvestigationTimelinePanelWrapper';
import { InvestigationSummaryPanelWrapper } from './InvestigationSummaryPanelWrapper';
import { InvestigationActionsPanelWrapper } from './InvestigationActionsPanelWrapper';

export const panelComponents: Record<string, React.FC<IDockviewPanelProps>> = {
  'evidence-board': EvidenceBoardPanelWrapper,
  'investigation-notes': InvestigationNotesPanelWrapper,
  'investigation-timeline': InvestigationTimelinePanelWrapper,
  'investigation-summary': InvestigationSummaryPanelWrapper,
  'investigation-actions': InvestigationActionsPanelWrapper,
};
