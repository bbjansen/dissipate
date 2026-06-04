import type { IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { CampaignSummaryPanelWrapper } from './CampaignSummaryPanelWrapper';
import { CampaignEvidencePanelWrapper } from './CampaignEvidencePanelWrapper';
import { CampaignTimelinePanelWrapper } from './CampaignTimelinePanelWrapper';
import { CampaignEvolutionPanelWrapper } from './CampaignEvolutionPanelWrapper';
import { CampaignSignalsPanelWrapper } from './CampaignSignalsPanelWrapper';
import { CampaignRelatedPanelWrapper } from './CampaignRelatedPanelWrapper';
import { CampaignNetworkPanelWrapper } from './CampaignNetworkPanelWrapper';
import { CampaignThreatPanelWrapper } from './CampaignThreatPanelWrapper';
import { CampaignTacticsPanelWrapper } from './CampaignTacticsPanelWrapper';
import { CampaignIOCPanelWrapper } from './CampaignIOCPanelWrapper';
import { CampaignConfidencePanelWrapper } from './CampaignConfidencePanelWrapper';
import { CampaignOverlapPanelWrapper } from './CampaignOverlapPanelWrapper';
import { CampaignWorkflowPanelWrapper } from './CampaignWorkflowPanelWrapper';
import { CampaignNotesPanelWrapper } from './CampaignNotesPanelWrapper';
import { CampaignBotScorePanelWrapper } from './CampaignBotScorePanelWrapper';

export const panelComponents: Record<string, React.FC<IDockviewPanelProps>> = {
  'campaign-summary': CampaignSummaryPanelWrapper,
  'campaign-evidence': CampaignEvidencePanelWrapper,
  'campaign-timeline': CampaignTimelinePanelWrapper,
  'campaign-evolution': CampaignEvolutionPanelWrapper,
  'campaign-signals': CampaignSignalsPanelWrapper,
  'campaign-related': CampaignRelatedPanelWrapper,
  'campaign-network': CampaignNetworkPanelWrapper,
  'campaign-threat': CampaignThreatPanelWrapper,
  'campaign-tactics': CampaignTacticsPanelWrapper,
  'campaign-ioc': CampaignIOCPanelWrapper,
  'campaign-confidence': CampaignConfidencePanelWrapper,
  'campaign-overlap': CampaignOverlapPanelWrapper,
  'campaign-workflow': CampaignWorkflowPanelWrapper,
  'campaign-notes': CampaignNotesPanelWrapper,
  'campaign-botscore': CampaignBotScorePanelWrapper,
};
