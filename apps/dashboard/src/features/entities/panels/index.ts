import { EntityTablePanel } from './entity-table-panel';
import { EntityGraphPanel } from './entity-graph-panel';

export const entityPanelComponents: Record<string, React.FC> = {
  'entity-graph': EntityGraphPanel,
  'entity-table': EntityTablePanel,
};
