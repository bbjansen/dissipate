import type { IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { EvidenceBoardPanelWrapper } from './evidence-board-panel-wrapper';
import { InvestigationNotesPanelWrapper } from './investigation-notes-panel-wrapper';
import { InvestigationTimelinePanelWrapper } from './investigation-timeline-panel-wrapper';
import { InvestigationSummaryPanelWrapper } from './investigation-summary-panel-wrapper';
import { InvestigationActionsPanelWrapper } from './investigation-actions-panel-wrapper';

export const panelComponents: Record<string, React.FC<IDockviewPanelProps>> = {
  'evidence-board': EvidenceBoardPanelWrapper,
  'investigation-notes': InvestigationNotesPanelWrapper,
  'investigation-timeline': InvestigationTimelinePanelWrapper,
  'investigation-summary': InvestigationSummaryPanelWrapper,
  'investigation-actions': InvestigationActionsPanelWrapper,
};
