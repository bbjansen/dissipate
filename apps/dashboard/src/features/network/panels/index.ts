import { NetworkGraphPanel } from './NetworkGraphPanel';
import { NetworkStatsPanel } from './NetworkStatsPanel';
import { NetworkNeighborhoodPanel } from './NetworkNeighborhoodPanel';
import { NetworkTopEdgesPanel } from './NetworkTopEdgesPanel';
import { NetworkPathFinderPanel } from './NetworkPathFinderPanel';
import { NetworkTimeSliderPanel } from './NetworkTimeSliderPanel';
import { NetworkLegendPanel } from './NetworkLegendPanel';
import { NetworkSelectionPanel } from './NetworkSelectionPanel';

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
