'use client'

import { useMemo } from 'react'
import { useParams } from 'next/navigation'
import dynamic from 'next/dynamic'
import {
  DockviewWorkspace,
  PanelShell,
  type IDockviewPanelProps,
  type WorkspaceConfig,
} from '@/shared/components/DockviewWorkspace'
import {
  AccountDetailProvider,
  useAccountDetailContext,
} from '@/features/accounts/AccountDetailContext'
import { AccountThreatProfile } from '@/features/accounts/AccountThreatProfile'
import { AccountScoreCard } from '@/features/accounts/AccountScoreCard'
import { AccountActivityCalendar } from '@/features/accounts/AccountActivityCalendar'
import { ScoreHistoryChart } from '@/features/accounts/ScoreHistoryChart'
import { PostingPatternChart } from '@/features/accounts/PostingPatternChart'
import { AccountObservationTimeline } from '@/features/accounts/AccountObservationTimeline'
import { AccountCampaignList } from '@/features/accounts/AccountCampaignList'
import { AccountEdgeList } from '@/features/accounts/AccountEdgeList'
import { AccountEntityPanel } from '@/features/accounts/AccountEntityPanel'
import { DemographicProfile } from '@/features/accounts/DemographicProfile'
import { BehaviorFingerprint } from '@/features/accounts/BehaviorFingerprint'
import { NarrativeBreakdown } from '@/features/accounts/NarrativeBreakdown'
import { TacticUsageChart } from '@/features/accounts/TacticUsageChart'
import { AccountLanguageProfile } from '@/features/accounts/AccountLanguageProfile'
import { AccountHashtagCloud } from '@/features/accounts/AccountHashtagCloud'
import { AccountEngagementChart } from '@/features/accounts/AccountEngagementChart'
import { AccountCoordinationNetwork } from '@/features/accounts/AccountCoordinationNetwork'
import { AccountRiskTimeline } from '@/features/accounts/AccountRiskTimeline'
import {
  ACCOUNT_DETAIL_PANELS,
  ACCOUNT_DETAIL_PRESETS,
  buildAccountDetailPreset,
} from '@/features/accounts/account-detail.workspace'

const AccountNetworkMini = dynamic(
  () =>
    import('@/features/accounts/AccountNetworkMini').then(
      (m) => m.AccountNetworkMini,
    ),
  { ssr: false },
)

// ---------------------------------------------------------------------------
// Panel components — each reads from AccountDetailContext
// ---------------------------------------------------------------------------

function ThreatProfilePanel(_props: IDockviewPanelProps) {
  const { account } = useAccountDetailContext()
  if (!account) return null
  return (
    <PanelShell>
      <AccountThreatProfile account={account} />
    </PanelShell>
  )
}

function ScoreCardPanel(_props: IDockviewPanelProps) {
  const { account } = useAccountDetailContext()
  if (!account) return null
  return (
    <PanelShell>
      <AccountScoreCard account={account} />
    </PanelShell>
  )
}

function ActivityCalendarPanel(_props: IDockviewPanelProps) {
  const { account } = useAccountDetailContext()
  if (!account) return null
  return (
    <PanelShell>
      <AccountActivityCalendar
        firstSeenAt={account.first_seen_at}
        lastSeenAt={account.last_seen_at}
        observationCount={account.observation_count ?? 0}
      />
    </PanelShell>
  )
}

function ScoreHistoryPanel(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext()
  return (
    <PanelShell>
      <ScoreHistoryChart accountId={accountId} />
    </PanelShell>
  )
}

function PostingPatternPanel(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext()
  return (
    <PanelShell>
      <PostingPatternChart accountId={accountId} />
    </PanelShell>
  )
}

function CampaignListPanel(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext()
  return (
    <PanelShell>
      <AccountCampaignList accountId={accountId} />
    </PanelShell>
  )
}

function ObservationTimelinePanel(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext()
  return (
    <PanelShell>
      <AccountObservationTimeline accountId={accountId} />
    </PanelShell>
  )
}

function EdgeListPanel(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext()
  return (
    <PanelShell>
      <AccountEdgeList accountId={accountId} />
    </PanelShell>
  )
}

function EntityPanelPanel(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext()
  return (
    <PanelShell>
      <AccountEntityPanel accountId={accountId} />
    </PanelShell>
  )
}

function NetworkMiniPanel(_props: IDockviewPanelProps) {
  const { accountId, account } = useAccountDetailContext()
  return (
    <PanelShell>
      <AccountNetworkMini
        accountId={accountId}
        automationScore={account?.automation_score ?? 0}
        coordinationScore={account?.coordination_score ?? 0}
      />
    </PanelShell>
  )
}

function DemographicProfilePanel(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext()
  return (
    <PanelShell>
      <DemographicProfile accountId={accountId} />
    </PanelShell>
  )
}

function BehaviorFingerprintPanel(_props: IDockviewPanelProps) {
  const { account } = useAccountDetailContext()
  if (!account) return null
  return (
    <PanelShell>
      <BehaviorFingerprint account={account} />
    </PanelShell>
  )
}

function NarrativeBreakdownPanel(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext()
  return (
    <PanelShell>
      <NarrativeBreakdown accountId={accountId} />
    </PanelShell>
  )
}

function TacticUsagePanel(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext()
  return (
    <PanelShell>
      <TacticUsageChart accountId={accountId} />
    </PanelShell>
  )
}

function LanguageProfilePanel(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext()
  return (
    <PanelShell>
      <AccountLanguageProfile accountId={accountId} />
    </PanelShell>
  )
}

function HashtagCloudPanel(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext()
  return (
    <PanelShell>
      <AccountHashtagCloud accountId={accountId} />
    </PanelShell>
  )
}

function EngagementChartPanel(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext()
  return (
    <PanelShell>
      <AccountEngagementChart accountId={accountId} />
    </PanelShell>
  )
}

function CoordinationNetworkPanel(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext()
  return (
    <PanelShell>
      <AccountCoordinationNetwork accountId={accountId} />
    </PanelShell>
  )
}

function RiskTimelinePanel(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext()
  return (
    <PanelShell>
      <AccountRiskTimeline accountId={accountId} />
    </PanelShell>
  )
}

// ---------------------------------------------------------------------------
// Component map — stable reference
// ---------------------------------------------------------------------------

const COMPONENTS: Record<string, React.FC<IDockviewPanelProps>> = {
  'threat-profile': ThreatProfilePanel,
  'score-card': ScoreCardPanel,
  'activity-calendar': ActivityCalendarPanel,
  'score-history': ScoreHistoryPanel,
  'posting-pattern': PostingPatternPanel,
  'campaign-list': CampaignListPanel,
  'observation-timeline': ObservationTimelinePanel,
  'edge-list': EdgeListPanel,
  'entity-panel': EntityPanelPanel,
  'network-mini': NetworkMiniPanel,
  'demographic-profile': DemographicProfilePanel,
  'behavior-fingerprint': BehaviorFingerprintPanel,
  'narrative-breakdown': NarrativeBreakdownPanel,
  'tactic-usage': TacticUsagePanel,
  'language-profile': LanguageProfilePanel,
  'hashtag-cloud': HashtagCloudPanel,
  'engagement-chart': EngagementChartPanel,
  'coordination-network': CoordinationNetworkPanel,
  'risk-timeline': RiskTimelinePanel,
}

// ---------------------------------------------------------------------------
// Inner workspace (needs context)
// ---------------------------------------------------------------------------

function AccountDetailWorkspace({ accountId }: { accountId: string }) {
  const config = useMemo<WorkspaceConfig>(
    () => ({
      pageId: `account-detail:${accountId}`,
      title: 'Account Detail',
      subtitle: accountId.length > 14
        ? `${accountId.slice(0, 8)}\u2026${accountId.slice(-4)}`
        : accountId,
      components: COMPONENTS,
      panels: ACCOUNT_DETAIL_PANELS,
      presets: ACCOUNT_DETAIL_PRESETS,
      buildPreset: buildAccountDetailPreset,
      defaultPreset: 'full-profile',
      backHref: '/accounts',
    }),
    [accountId],
  )

  return <DockviewWorkspace config={config} />
}

// ---------------------------------------------------------------------------
// Page — wraps everything in context provider
// ---------------------------------------------------------------------------

export default function AccountDetailPage() {
  const { id } = useParams<{ id: string }>()

  return (
    <AccountDetailProvider accountId={id}>
      <AccountDetailWorkspace accountId={id} />
    </AccountDetailProvider>
  )
}
