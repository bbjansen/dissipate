import { AccountTablePanel } from './AccountTablePanel';
import { AccountScatterPlotPanel } from './AccountScatterPlotPanel';
import { ScoreHeatmapPanel } from './ScoreHeatmapPanel';
import { AccountFiltersPanel } from './AccountFiltersPanel';

export const accountPanelComponents: Record<string, React.FC> = {
  'account-table': AccountTablePanel,
  'account-scatter-plot': AccountScatterPlotPanel,
  'score-heatmap': ScoreHeatmapPanel,
  'account-filters': AccountFiltersPanel,
};
