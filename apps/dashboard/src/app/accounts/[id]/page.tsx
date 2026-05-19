'use client'

import { useMemo } from 'react'
import { useParams, useRouter } from 'next/navigation'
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
}

// ---------------------------------------------------------------------------
// Back button for headerRight
// ---------------------------------------------------------------------------

function BackButton() {
  const router = useRouter()
  return (
    <button
      onClick={() => router.push('/accounts')}
      className="group flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm text-gray-500 transition-colors hover:bg-gray-800 hover:text-gray-300"
    >
      <svg
        className="h-4 w-4 transition-transform group-hover:-translate-x-0.5"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={2}
      >
        <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
      </svg>
      Account Explorer
    </button>
  )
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
      headerRight: <BackButton />,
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
