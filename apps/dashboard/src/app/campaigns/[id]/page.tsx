'use client'

import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'next/navigation'
import {
  DockviewWorkspace,
  PanelShell,
  type IDockviewPanelProps,
  type WorkspaceConfig,
} from '@/shared/components/DockviewWorkspace'
import {
  CampaignDetailProvider,
  useCampaignDetailContext,
} from '@/features/campaigns/CampaignDetailContext'
import { CampaignSummaryPanel } from '@/features/campaigns/CampaignSummaryPanel'
import { CampaignEvidenceFeed } from '@/features/campaigns/CampaignEvidenceFeed'
import { CampaignTimelinePanel } from '@/features/campaigns/CampaignTimelinePanel'
import { CampaignEvolutionTimeline } from '@/features/campaigns/CampaignEvolutionTimeline'
import { CampaignSignalsPanel } from '@/features/campaigns/CampaignSignalsPanel'
import { CampaignRelatedPanel } from '@/features/campaigns/CampaignRelatedPanel'
import { BotScoreBreakdownPanel } from '@/features/campaigns/BotScoreBreakdownPanel'
import { ThreatAssessmentPanel } from '@/features/campaigns/ThreatAssessmentPanel'
import { TacticMappingPanel } from '@/features/campaigns/TacticMappingPanel'
import { IOCPanel } from '@/features/campaigns/IOCPanel'
import { ConfidenceTrendChart } from '@/features/campaigns/ConfidenceTrendChart'
import { CampaignOverlapChart } from '@/features/campaigns/CampaignOverlapChart'
import { GuardianWorkflowPanel } from '@/features/guardian/GuardianWorkflowPanel'
import { AnalystReviewPanel } from '@/features/review/AnalystReviewPanel'
import { CampaignNotesPanel } from '@/features/campaigns/CampaignNotesPanel'
import { CampaignReportExport } from '@/features/campaigns/CampaignReportExport'
import { StatusBadge } from '@/shared/components/StatusBadge'
import {
  getThreatLevel,
  THREAT_COLORS,
  formatRelativeTime,
} from '@/features/campaigns/campaign.types'
import {
  CAMPAIGN_DETAIL_PANELS,
  CAMPAIGN_DETAIL_PRESETS,
  buildCampaignDetailPreset,
} from '@/features/campaigns/campaign-detail.workspace'

// ---------------------------------------------------------------------------
// Lazy-loaded network graph (useEffect import, NOT next/dynamic)
// ---------------------------------------------------------------------------

type CoordinationNetworkGraphType = typeof import('@/features/network/CoordinationNetworkGraph').CoordinationNetworkGraph

// ---------------------------------------------------------------------------
// Panel components -- each reads from CampaignDetailContext
// ---------------------------------------------------------------------------

function SummaryPanel(_props: IDockviewPanelProps) {
  const { campaign } = useCampaignDetailContext()
  if (!campaign) return null
  return (
    <PanelShell>
      <CampaignSummaryPanel campaign={campaign} />
    </PanelShell>
  )
}

function EvidencePanel(_props: IDockviewPanelProps) {
  const { campaignId } = useCampaignDetailContext()
  return (
    <PanelShell>
      <CampaignEvidenceFeed campaignId={campaignId} />
    </PanelShell>
  )
}

function TimelinePanel(_props: IDockviewPanelProps) {
  const { campaign, timelineData } = useCampaignDetailContext()
  if (!campaign) return null
  return (
    <PanelShell>
      <CampaignTimelinePanel
        data={timelineData}
        peakActivity={campaign.peak_activity_at ?? null}
        firstObserved={campaign.first_activity_at}
        lastObserved={campaign.last_activity_at}
      />
    </PanelShell>
  )
}

function EvolutionPanel(_props: IDockviewPanelProps) {
  const { campaign } = useCampaignDetailContext()
  if (!campaign) return null
  return (
    <PanelShell>
      <CampaignEvolutionTimeline campaign={campaign} />
    </PanelShell>
  )
}

function SignalsPanel(_props: IDockviewPanelProps) {
  const { campaign } = useCampaignDetailContext()
  if (!campaign) return null
  return (
    <PanelShell>
      <CampaignSignalsPanel signals={campaign.signal_flags ?? []} />
    </PanelShell>
  )
}

function RelatedPanel(_props: IDockviewPanelProps) {
  const { campaign, campaignId, relatedCampaigns, isLoadingRelated } = useCampaignDetailContext()
  if (!campaign) return null
  return (
    <PanelShell>
      <CampaignRelatedPanel
        campaigns={relatedCampaigns}
        isLoading={isLoadingRelated}
        currentNarratives={campaign.primary_narratives}
        currentHashtags={campaign.primary_hashtags}
        currentCampaignId={campaignId}
      />
    </PanelShell>
  )
}

function NetworkPanel(_props: IDockviewPanelProps) {
  const { graphData } = useCampaignDetailContext()
  const [Graph, setGraph] = useState<CoordinationNetworkGraphType | null>(null)

  useEffect(() => {
    let cancelled = false
    import('@/features/network/CoordinationNetworkGraph').then((m) => {
      if (!cancelled) setGraph(() => m.CoordinationNetworkGraph)
    })
    return () => { cancelled = true }
  }, [])

  if (!Graph) {
    return (
      <PanelShell>
        <div className="flex h-full items-center justify-center text-xs text-content-muted">
          Loading graph...
        </div>
      </PanelShell>
    )
  }

  return (
    <PanelShell>
      <Graph dto={graphData} />
    </PanelShell>
  )
}

function ThreatPanel(_props: IDockviewPanelProps) {
  const { campaign } = useCampaignDetailContext()
  if (!campaign) return null
  return (
    <PanelShell>
      <ThreatAssessmentPanel campaign={campaign} />
    </PanelShell>
  )
}

function TacticsPanel(_props: IDockviewPanelProps) {
  const { campaign } = useCampaignDetailContext()
  if (!campaign) return null
  return (
    <PanelShell>
      <TacticMappingPanel campaign={campaign} />
    </PanelShell>
  )
}

function IOCPanelWrapper(_props: IDockviewPanelProps) {
  const { campaign, campaignId } = useCampaignDetailContext()
  if (!campaign) return null
  return (
    <PanelShell>
      <IOCPanel campaign={campaign} campaignId={campaignId} />
    </PanelShell>
  )
}

function ConfidencePanel(_props: IDockviewPanelProps) {
  const { campaign, timelineData } = useCampaignDetailContext()
  if (!campaign) return null
  return (
    <PanelShell>
      <ConfidenceTrendChart campaign={campaign} timelineData={timelineData} />
    </PanelShell>
  )
}

function OverlapPanel(_props: IDockviewPanelProps) {
  const { campaign, relatedCampaigns } = useCampaignDetailContext()
  if (!campaign) return null
  return (
    <PanelShell>
      <CampaignOverlapChart
        currentCampaign={campaign}
        relatedCampaigns={relatedCampaigns}
      />
    </PanelShell>
  )
}

function WorkflowPanel(_props: IDockviewPanelProps) {
  const { campaign, isGuardianRole, userTrustScore } = useCampaignDetailContext()
  if (!campaign) return null
  return (
    <PanelShell>
      {isGuardianRole ? (
        <GuardianWorkflowPanel campaign={campaign} userTrustScore={userTrustScore} />
      ) : (
        <AnalystReviewPanel campaign={campaign} userTrustScore={userTrustScore} />
      )}
    </PanelShell>
  )
}

function NotesPanel(_props: IDockviewPanelProps) {
  const { campaignId } = useCampaignDetailContext()
  return (
    <PanelShell>
      <CampaignNotesPanel campaignId={campaignId} />
    </PanelShell>
  )
}

function BotScorePanel(_props: IDockviewPanelProps) {
  const { botScoreData } = useCampaignDetailContext()
  return (
    <PanelShell>
      <BotScoreBreakdownPanel data={botScoreData} />
    </PanelShell>
  )
}

// ---------------------------------------------------------------------------
// Component map -- stable reference
// ---------------------------------------------------------------------------

const COMPONENTS: Record<string, React.FC<IDockviewPanelProps>> = {
  'campaign-summary': SummaryPanel,
  'campaign-evidence': EvidencePanel,
  'campaign-timeline': TimelinePanel,
  'campaign-evolution': EvolutionPanel,
  'campaign-signals': SignalsPanel,
  'campaign-related': RelatedPanel,
  'campaign-network': NetworkPanel,
  'campaign-threat': ThreatPanel,
  'campaign-tactics': TacticsPanel,
  'campaign-ioc': IOCPanelWrapper,
  'campaign-confidence': ConfidencePanel,
  'campaign-overlap': OverlapPanel,
  'campaign-workflow': WorkflowPanel,
  'campaign-notes': NotesPanel,
  'campaign-botscore': BotScorePanel,
}

// ---------------------------------------------------------------------------
// Header stats
// ---------------------------------------------------------------------------

function CampaignHeaderStats() {
  const { campaign } = useCampaignDetailContext()
  if (!campaign) return null
  const threatLevel = getThreatLevel(campaign.coordination_score)
  const threatColor = THREAT_COLORS[threatLevel]

  return (
    <>
      <StatusBadge status={campaign.status} />
      <span className="h-3 w-px bg-gray-800" />
      <div className="flex items-center gap-1.5">
        <span
          className="h-2 w-2 rounded-full"
          style={{ backgroundColor: threatColor }}
        />
        <span className="text-[10px] font-bold font-mono tabular-nums text-content">
          {Math.round(campaign.coordination_score * 100)}%
        </span>
        <span className="text-[10px] text-content-muted">coordination</span>
      </div>
      <span className="h-3 w-px bg-gray-800" />
      <span className="text-[10px] text-content-muted" title={campaign.last_activity_at}>
        Last active {formatRelativeTime(campaign.last_activity_at)}
      </span>
    </>
  )
}

// ---------------------------------------------------------------------------
// Header actions
// ---------------------------------------------------------------------------

function CampaignHeaderActions() {
  const { campaign, campaignId, relatedCampaigns } = useCampaignDetailContext()
  if (!campaign) return null
  return (
    <CampaignReportExport
      campaign={campaign}
      campaignId={campaignId}
      relatedCampaigns={relatedCampaigns}
    />
  )
}

// ---------------------------------------------------------------------------
// Inner workspace (needs context)
// ---------------------------------------------------------------------------

function CampaignDetailWorkspace({ campaignId }: { campaignId: string }) {
  const { campaign, displayName } = useCampaignDetailContext()

  const config = useMemo<WorkspaceConfig>(
    () => ({
      pageId: `campaign-detail:${campaignId}`,
      title: displayName,
      subtitle: campaign?.status,
      backHref: '/campaigns',
      stats: <CampaignHeaderStats />,
      actions: <CampaignHeaderActions />,
      components: COMPONENTS,
      panels: CAMPAIGN_DETAIL_PANELS,
      presets: CAMPAIGN_DETAIL_PRESETS,
      buildPreset: buildCampaignDetailPreset,
      defaultPreset: 'investigation',
    }),
    [campaignId, displayName, campaign?.status],
  )

  return <DockviewWorkspace config={config} />
}

// ---------------------------------------------------------------------------
// Page -- wraps everything in context provider
// ---------------------------------------------------------------------------

export default function CampaignDetailPage() {
  const { id } = useParams<{ id: string }>()

  return (
    <CampaignDetailProvider campaignId={id}>
      <CampaignDetailWorkspace campaignId={id} />
    </CampaignDetailProvider>
  )
}
