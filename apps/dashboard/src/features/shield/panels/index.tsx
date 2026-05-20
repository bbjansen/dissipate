import { ShieldStatusPanel } from './ShieldStatusPanel';
import { FeedHealthPanel } from './FeedHealthPanel';
import { ShieldInsightsPanel } from './ShieldInsightsPanel';

// Plan B panels — placeholder until implemented
const PlaceholderPanel = () => (
  <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
    Coming soon
  </div>
);

export const shieldPanelComponents: Record<string, React.FC> = {
  'shield-status': ShieldStatusPanel,
  'shield-health': FeedHealthPanel,
  'shield-insights': ShieldInsightsPanel,
  'shield-threats': PlaceholderPanel,
  'shield-accounts': PlaceholderPanel,
  'shield-narratives': PlaceholderPanel,
  'shield-filters': PlaceholderPanel,
  'shield-notifications': PlaceholderPanel,
  'shield-platforms': PlaceholderPanel,
  'shield-timeline': PlaceholderPanel,
  'shield-network': PlaceholderPanel,
  'shield-sources': PlaceholderPanel,
};
