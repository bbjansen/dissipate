import type { IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { AccountThreatProfilePanelWrapper } from './account-threat-profile-panel-wrapper';
import { AccountScoreCardPanelWrapper } from './account-score-card-panel-wrapper';
import { AccountActivityCalendarPanelWrapper } from './account-activity-calendar-panel-wrapper';
import { AccountScoreHistoryPanelWrapper } from './account-score-history-panel-wrapper';
import { AccountPostingPatternPanelWrapper } from './account-posting-pattern-panel-wrapper';
import { AccountCampaignListPanelWrapper } from './account-campaign-list-panel-wrapper';
import { AccountObservationTimelinePanelWrapper } from './account-observation-timeline-panel-wrapper';
import { AccountEdgeListPanelWrapper } from './account-edge-list-panel-wrapper';
import { AccountEntityPanelWrapper } from './account-entity-panel-wrapper';
import { AccountNetworkMiniPanelWrapper } from './account-network-mini-panel-wrapper';
import { AccountDemographicProfilePanelWrapper } from './account-demographic-profile-panel-wrapper';
import { AccountBehaviorFingerprintPanelWrapper } from './account-behavior-fingerprint-panel-wrapper';
import { AccountNarrativeBreakdownPanelWrapper } from './account-narrative-breakdown-panel-wrapper';
import { AccountTacticUsagePanelWrapper } from './account-tactic-usage-panel-wrapper';
import { AccountLanguageProfilePanelWrapper } from './account-language-profile-panel-wrapper';
import { AccountHashtagCloudPanelWrapper } from './account-hashtag-cloud-panel-wrapper';
import { AccountEngagementChartPanelWrapper } from './account-engagement-chart-panel-wrapper';
import { AccountCoordinationNetworkPanelWrapper } from './account-coordination-network-panel-wrapper';
import { AccountRiskTimelinePanelWrapper } from './account-risk-timeline-panel-wrapper';
import { AccountToneSentimentPanelWrapper } from './account-tone-sentiment-panel-wrapper';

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
  'tone-sentiment': AccountToneSentimentPanelWrapper,
};
