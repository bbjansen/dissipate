/* eslint-disable max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { DetailPanelWrapper } from '@/shared/workspace/detail-panel-wrapper';
import {
  AccountDetailProvider,
  useAccountDetailContext,
} from '@/features/accounts/account-detail-context';
import { PanelShellBasic as PanelShell } from '@/shared/components/panel-shell';
import { AccountThreatProfile } from '@/features/accounts/account-threat-profile';
import { AccountScoreCard } from '@/features/accounts/account-score-card';
import { AccountActivityCalendar } from '@/features/accounts/account-activity-calendar';
import { ScoreHistoryChart } from '@/features/accounts/score-history-chart';
import { PostingPatternChart } from '@/features/accounts/posting-pattern-chart';
import { AccountObservationTimeline } from '@/features/accounts/account-observation-timeline';
import { AccountCampaignList } from '@/features/accounts/account-campaign-list';
import { AccountEdgeList } from '@/features/accounts/account-edge-list';
import { AccountEntityPanel } from '@/features/accounts/account-entity-panel';
import { DemographicProfile } from '@/features/accounts/demographic-profile';
import { BehaviorFingerprint } from '@/features/accounts/behavior-fingerprint';
import { NarrativeBreakdown } from '@/features/accounts/narrative-breakdown';
import { TacticUsageChart } from '@/features/accounts/tactic-usage-chart';
import { AccountLanguageProfile } from '@/features/accounts/account-language-profile';
import { AccountHashtagCloud } from '@/features/accounts/account-hashtag-cloud';
import { AccountEngagementChart } from '@/features/accounts/account-engagement-chart';
import { AccountCoordinationNetwork } from '@/features/accounts/account-coordination-network';
import { AccountRiskTimeline } from '@/features/accounts/account-risk-timeline';
import { AccountNetworkMini } from '@/features/accounts/account-network-mini';
import { ToneSentimentProfile } from '@/features/accounts/tone-sentiment-profile';

// ---------------------------------------------------------------------------
// Helper: wraps an inner renderer with the ID prompt + provider pattern
// ---------------------------------------------------------------------------

function withAccountId(Inner: React.FC): React.FC {
  return function WorkspaceAccountPanel() {
    return (
      <DetailPanelWrapper label="Account ID" placeholder="Paste account UUID...">
        {(accountId) => (
          <AccountDetailProvider accountId={accountId}>
            <Inner />
          </AccountDetailProvider>
        )}
      </DetailPanelWrapper>
    );
  };
}

// ---------------------------------------------------------------------------
// Inner renderers — read from AccountDetailContext
// ---------------------------------------------------------------------------

function ThreatProfileInner() {
  const { account } = useAccountDetailContext();
  if (!account) return null;
  return (
    <PanelShell>
      <AccountThreatProfile account={account} />
    </PanelShell>
  );
}

function ScoreCardInner() {
  const { account } = useAccountDetailContext();
  if (!account) return null;
  return (
    <PanelShell>
      <AccountScoreCard account={account} />
    </PanelShell>
  );
}

function ActivityCalendarInner() {
  const { account } = useAccountDetailContext();
  if (!account) return null;
  return (
    <PanelShell>
      <AccountActivityCalendar
        firstSeenAt={account.first_seen_at}
        lastSeenAt={account.last_seen_at}
        observationCount={account.observation_count ?? 0}
      />
    </PanelShell>
  );
}

function ScoreHistoryInner() {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <ScoreHistoryChart accountId={accountId} />
    </PanelShell>
  );
}

function PostingPatternInner() {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <PostingPatternChart accountId={accountId} />
    </PanelShell>
  );
}

function CampaignListInner() {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <AccountCampaignList accountId={accountId} />
    </PanelShell>
  );
}

function ObservationTimelineInner() {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <AccountObservationTimeline accountId={accountId} />
    </PanelShell>
  );
}

function EdgeListInner() {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <AccountEdgeList accountId={accountId} />
    </PanelShell>
  );
}

function EntityPanelInner() {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <AccountEntityPanel accountId={accountId} />
    </PanelShell>
  );
}

function NetworkMiniInner() {
  const { accountId, account } = useAccountDetailContext();
  return (
    <PanelShell>
      <AccountNetworkMini
        accountId={accountId}
        automationScore={account?.automation_score ?? 0}
        coordinationScore={account?.coordination_score ?? 0}
      />
    </PanelShell>
  );
}

function DemographicProfileInner() {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <DemographicProfile accountId={accountId} />
    </PanelShell>
  );
}

function BehaviorFingerprintInner() {
  const { account } = useAccountDetailContext();
  if (!account) return null;
  return (
    <PanelShell>
      <BehaviorFingerprint account={account} />
    </PanelShell>
  );
}

function NarrativeBreakdownInner() {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <NarrativeBreakdown accountId={accountId} />
    </PanelShell>
  );
}

function TacticUsageInner() {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <TacticUsageChart accountId={accountId} />
    </PanelShell>
  );
}

function LanguageProfileInner() {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <AccountLanguageProfile accountId={accountId} />
    </PanelShell>
  );
}

function HashtagCloudInner() {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <AccountHashtagCloud accountId={accountId} />
    </PanelShell>
  );
}

function EngagementChartInner() {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <AccountEngagementChart accountId={accountId} />
    </PanelShell>
  );
}

function CoordinationNetworkInner() {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <AccountCoordinationNetwork accountId={accountId} />
    </PanelShell>
  );
}

function RiskTimelineInner() {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <AccountRiskTimeline accountId={accountId} />
    </PanelShell>
  );
}

function ToneSentimentInner() {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <ToneSentimentProfile accountId={accountId} />
    </PanelShell>
  );
}

// ---------------------------------------------------------------------------
// Exported workspace panel components
// ---------------------------------------------------------------------------

export const workspaceAccountDetailPanels: Record<string, React.FC> = {
  'threat-profile': withAccountId(ThreatProfileInner),
  'score-card': withAccountId(ScoreCardInner),
  'activity-calendar': withAccountId(ActivityCalendarInner),
  'score-history': withAccountId(ScoreHistoryInner),
  'posting-pattern': withAccountId(PostingPatternInner),
  'campaign-list': withAccountId(CampaignListInner),
  'observation-timeline': withAccountId(ObservationTimelineInner),
  'edge-list': withAccountId(EdgeListInner),
  'entity-panel': withAccountId(EntityPanelInner),
  'network-mini': withAccountId(NetworkMiniInner),
  'demographic-profile': withAccountId(DemographicProfileInner),
  'behavior-fingerprint': withAccountId(BehaviorFingerprintInner),
  'narrative-breakdown': withAccountId(NarrativeBreakdownInner),
  'tactic-usage': withAccountId(TacticUsageInner),
  'language-profile': withAccountId(LanguageProfileInner),
  'hashtag-cloud': withAccountId(HashtagCloudInner),
  'engagement-chart': withAccountId(EngagementChartInner),
  'coordination-network': withAccountId(CoordinationNetworkInner),
  'risk-timeline': withAccountId(RiskTimelineInner),
  'tone-sentiment': withAccountId(ToneSentimentInner),
};
