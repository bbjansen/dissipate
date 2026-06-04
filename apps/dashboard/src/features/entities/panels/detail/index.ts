import type { IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { EntityCoOccurrencesPanelWrapper } from './entity-co-occurrences-panel-wrapper';
import { EntityGraphPanelWrapper } from './entity-graph-panel-wrapper';
import { EntityMentionsPanelWrapper } from './entity-mentions-panel-wrapper';
import { EntityTagsPanelWrapper } from './entity-tags-panel-wrapper';
import { EntityPlatformsPanelWrapper } from './entity-platforms-panel-wrapper';
import { EntityAccountsPanelWrapper } from './entity-accounts-panel-wrapper';
import { EntitySentimentPanelWrapper } from './entity-sentiment-panel-wrapper';
import { EntityTypeDistributionPanelWrapper } from './entity-type-distribution-panel-wrapper';

export const panelComponents: Record<string, React.FC<IDockviewPanelProps>> = {
  'entity-cooccurrences': EntityCoOccurrencesPanelWrapper,
  'entity-graph': EntityGraphPanelWrapper,
  'entity-mentions': EntityMentionsPanelWrapper,
  'entity-tags': EntityTagsPanelWrapper,
  'entity-platforms': EntityPlatformsPanelWrapper,
  'entity-accounts': EntityAccountsPanelWrapper,
  'entity-sentiment': EntitySentimentPanelWrapper,
  'entity-type-distribution': EntityTypeDistributionPanelWrapper,
};
