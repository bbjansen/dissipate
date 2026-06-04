import type { IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { AccountThreatProfilePanelWrapper } from './AccountThreatProfilePanelWrapper';
import { AccountScoreCardPanelWrapper } from './AccountScoreCardPanelWrapper';
import { AccountActivityCalendarPanelWrapper } from './AccountActivityCalendarPanelWrapper';
import { AccountScoreHistoryPanelWrapper } from './AccountScoreHistoryPanelWrapper';
import { AccountPostingPatternPanelWrapper } from './AccountPostingPatternPanelWrapper';
import { AccountCampaignListPanelWrapper } from './AccountCampaignListPanelWrapper';
import { AccountObservationTimelinePanelWrapper } from './AccountObservationTimelinePanelWrapper';
import { AccountEdgeListPanelWrapper } from './AccountEdgeListPanelWrapper';
import { AccountEntityPanelWrapper } from './AccountEntityPanelWrapper';
import { AccountNetworkMiniPanelWrapper } from './AccountNetworkMiniPanelWrapper';
import { AccountDemographicProfilePanelWrapper } from './AccountDemographicProfilePanelWrapper';
import { AccountBehaviorFingerprintPanelWrapper } from './AccountBehaviorFingerprintPanelWrapper';
import { AccountNarrativeBreakdownPanelWrapper } from './AccountNarrativeBreakdownPanelWrapper';
import { AccountTacticUsagePanelWrapper } from './AccountTacticUsagePanelWrapper';
import { AccountLanguageProfilePanelWrapper } from './AccountLanguageProfilePanelWrapper';
import { AccountHashtagCloudPanelWrapper } from './AccountHashtagCloudPanelWrapper';
import { AccountEngagementChartPanelWrapper } from './AccountEngagementChartPanelWrapper';
import { AccountCoordinationNetworkPanelWrapper } from './AccountCoordinationNetworkPanelWrapper';
import { AccountRiskTimelinePanelWrapper } from './AccountRiskTimelinePanelWrapper';

export const panelComponents: Record<string, React.FC<IDockviewPanelProps>> = {
  'threat-profile': AccountThreatProfilePanelWrapper,
  'score-card': AccountScoreCardPanelWrapper,
  'activity-calendar': AccountActivityCalendarPanelWrapper,
  'score-history': AccountScoreHistoryPanelWrapper,
  'posting-pattern': AccountPostingPatternPanelWrapper,
  'campaign-list': AccountCampaignListPanelWrapper,
  'observation-timeline': AccountObservationTimelinePanelWrapper,
  'edge-list': AccountEdgeListPanelWrapper,
  'entity-panel': AccountEntityPanelWrapper,
  'network-mini': AccountNetworkMiniPanelWrapper,
  'demographic-profile': AccountDemographicProfilePanelWrapper,
  'behavior-fingerprint': AccountBehaviorFingerprintPanelWrapper,
  'narrative-breakdown': AccountNarrativeBreakdownPanelWrapper,
  'tactic-usage': AccountTacticUsagePanelWrapper,
  'language-profile': AccountLanguageProfilePanelWrapper,
  'hashtag-cloud': AccountHashtagCloudPanelWrapper,
  'engagement-chart': AccountEngagementChartPanelWrapper,
  'coordination-network': AccountCoordinationNetworkPanelWrapper,
  'risk-timeline': AccountRiskTimelinePanelWrapper,
};
