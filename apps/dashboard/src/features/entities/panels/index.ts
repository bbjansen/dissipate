import { EntityTablePanel } from './EntityTablePanel';
import { EntityGraphPanel } from './EntityGraphPanel';

export const entityPanelComponents: Record<string, React.FC> = {
  'entity-graph': EntityGraphPanel,
  'entity-table': EntityTablePanel,
};
