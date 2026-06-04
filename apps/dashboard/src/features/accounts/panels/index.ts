import { AccountTablePanel } from './account-table-panel';
import { AccountScatterPlotPanel } from './account-scatter-plot-panel';
import { ScoreHeatmapPanel } from './score-heatmap-panel';
import { AccountFiltersPanel } from './account-filters-panel';

export const accountPanelComponents: Record<string, React.FC> = {
  'account-table': AccountTablePanel,
  'account-scatter-plot': AccountScatterPlotPanel,
  'score-heatmap': ScoreHeatmapPanel,
  'account-filters': AccountFiltersPanel,
};
