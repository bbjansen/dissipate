import type { IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { EntityCoOccurrencesPanelWrapper } from './EntityCoOccurrencesPanelWrapper';
import { EntityGraphPanelWrapper } from './EntityGraphPanelWrapper';
import { EntityMentionsPanelWrapper } from './EntityMentionsPanelWrapper';
import { EntityTagsPanelWrapper } from './EntityTagsPanelWrapper';
import { EntityPlatformsPanelWrapper } from './EntityPlatformsPanelWrapper';
import { EntityAccountsPanelWrapper } from './EntityAccountsPanelWrapper';
import { EntitySentimentPanelWrapper } from './EntitySentimentPanelWrapper';
import { EntityTypeDistributionPanelWrapper } from './EntityTypeDistributionPanelWrapper';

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
