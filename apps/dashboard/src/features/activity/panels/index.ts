import { ActivityFeedPanelWrapper } from './activity-feed-panel-wrapper';
import { NarrativeTimelinePanelWrapper } from './narrative-timeline-panel-wrapper';
import { ThreatGaugePanelWrapper } from './threat-gauge-panel-wrapper';
import { TacticHeatmapPanelWrapper } from './tactic-heatmap-panel-wrapper';
import { EntityGraphPanelWrapper } from './entity-graph-panel-wrapper';
import { ThreatMapPanelWrapper } from './threat-map-panel-wrapper';
import { PipelineKanbanPanelWrapper } from './pipeline-kanban-panel-wrapper';
import { NarrativeCategoryPanelWrapper } from './narrative-category-panel-wrapper';
import { ThreatLevelPanelWrapper } from './threat-level-panel-wrapper';
import { TacticFrequencyPanelWrapper } from './tactic-frequency-panel-wrapper';
import { EmotionalValencePanelWrapper } from './emotional-valence-panel-wrapper';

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
