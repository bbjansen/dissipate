import { NetworkGraphPanel } from './network-graph-panel';
import { NetworkStatsPanel } from './network-stats-panel';
import { NetworkNeighborhoodPanel } from './network-neighborhood-panel';
import { NetworkTopEdgesPanel } from './network-top-edges-panel';
import { NetworkPathFinderPanel } from './network-path-finder-panel';
import { NetworkTimeSliderPanel } from './network-time-slider-panel';
import { NetworkLegendPanel } from './network-legend-panel';
import { NetworkSelectionPanel } from './network-selection-panel';

export const networkPanelComponents: Record<string, React.FC> = {
  'network-graph': NetworkGraphPanel,
  'network-stats': NetworkStatsPanel,
  'network-neighborhood': NetworkNeighborhoodPanel,
  'network-top-edges': NetworkTopEdgesPanel,
  'network-path-finder': NetworkPathFinderPanel,
  'network-time-slider': NetworkTimeSliderPanel,
  'network-legend': NetworkLegendPanel,
  'network-selection': NetworkSelectionPanel,
};
