import { ActivityFeedPanelWrapper } from './ActivityFeedPanelWrapper';
import { NarrativeTimelinePanelWrapper } from './NarrativeTimelinePanelWrapper';
import { ThreatGaugePanelWrapper } from './ThreatGaugePanelWrapper';
import { TacticHeatmapPanelWrapper } from './TacticHeatmapPanelWrapper';
import { EntityGraphPanelWrapper } from './EntityGraphPanelWrapper';
import { ThreatMapPanelWrapper } from './ThreatMapPanelWrapper';
import { PipelineKanbanPanelWrapper } from './PipelineKanbanPanelWrapper';
import { NarrativeCategoryPanelWrapper } from './NarrativeCategoryPanelWrapper';
import { ThreatLevelPanelWrapper } from './ThreatLevelPanelWrapper';
import { TacticFrequencyPanelWrapper } from './TacticFrequencyPanelWrapper';
import { EmotionalValencePanelWrapper } from './EmotionalValencePanelWrapper';

export const activityPanelComponents: Record<string, React.FC> = {
  'activity-feed': ActivityFeedPanelWrapper,
  'narrative-timeline': NarrativeTimelinePanelWrapper,
  'threat-gauge': ThreatGaugePanelWrapper,
  'tactic-heatmap': TacticHeatmapPanelWrapper,
  'entity-cooccurrence': EntityGraphPanelWrapper,
  'threat-map': ThreatMapPanelWrapper,
  'pipeline-kanban': PipelineKanbanPanelWrapper,
  'narrative-categories': NarrativeCategoryPanelWrapper,
  'threat-levels': ThreatLevelPanelWrapper,
  'tactic-frequency': TacticFrequencyPanelWrapper,
  'emotional-valence': EmotionalValencePanelWrapper,
};
