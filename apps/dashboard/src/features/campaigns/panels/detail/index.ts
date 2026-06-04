import type { IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { CampaignSummaryPanelWrapper } from './campaign-summary-panel-wrapper';
import { CampaignEvidencePanelWrapper } from './campaign-evidence-panel-wrapper';
import { CampaignTimelinePanelWrapper } from './campaign-timeline-panel-wrapper';
import { CampaignEvolutionPanelWrapper } from './campaign-evolution-panel-wrapper';
import { CampaignSignalsPanelWrapper } from './campaign-signals-panel-wrapper';
import { CampaignRelatedPanelWrapper } from './campaign-related-panel-wrapper';
import { CampaignNetworkPanelWrapper } from './campaign-network-panel-wrapper';
import { CampaignThreatPanelWrapper } from './campaign-threat-panel-wrapper';
import { CampaignTacticsPanelWrapper } from './campaign-tactics-panel-wrapper';
import { CampaignIOCPanelWrapper } from './campaign-ioc-panel-wrapper';
import { CampaignConfidencePanelWrapper } from './campaign-confidence-panel-wrapper';
import { CampaignOverlapPanelWrapper } from './campaign-overlap-panel-wrapper';
import { CampaignWorkflowPanelWrapper } from './campaign-workflow-panel-wrapper';
import { CampaignNotesPanelWrapper } from './campaign-notes-panel-wrapper';
import { CampaignBotScorePanelWrapper } from './campaign-bot-score-panel-wrapper';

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
