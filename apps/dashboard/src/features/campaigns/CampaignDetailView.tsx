'use client'
import { useParams, useRouter } from 'next/navigation'
import { useState } from 'react'
import { useCampaignDetail } from './CampaignDetailView.hook'
import { CampaignSummaryPanel } from './CampaignSummaryPanel'
import { CampaignEvidenceFeed } from './CampaignEvidenceFeed'
import { CampaignTimelinePanel } from './CampaignTimelinePanel'
import { CampaignSignalsPanel } from './CampaignSignalsPanel'
import { CampaignRelatedPanel } from './CampaignRelatedPanel'
import { CampaignAuditTrail } from './CampaignAuditTrail'
import { CampaignEvolutionTimeline } from './CampaignEvolutionTimeline'
import { NarrativeDriftPanel } from './NarrativeDriftPanel'
import { BotScoreBreakdownPanel } from './BotScoreBreakdownPanel'
import type { BotScoreData } from './BotScoreBreakdownPanel'
import { TemporalCoordinationHeatmap } from './TemporalCoordinationHeatmap'
import { CoordinationNetworkGraph } from '@/features/network/CoordinationNetworkGraph'
import { GuardianWorkflowPanel } from '@/features/guardian/GuardianWorkflowPanel'
import { AnalystReviewPanel } from '@/features/review/AnalystReviewPanel'
import { CampaignNotesPanel } from './CampaignNotesPanel'
import { CampaignReportExport } from './CampaignReportExport'
import { ThreatAssessmentPanel } from './ThreatAssessmentPanel'
import { TacticMappingPanel } from './TacticMappingPanel'
import { IOCPanel } from './IOCPanel'
import { ConfidenceTrendChart } from './ConfidenceTrendChart'
import { CampaignOverlapChart } from './CampaignOverlapChart'
import { PlatformFlowChart } from './PlatformFlowChart'
import { useAuth } from '@/shared/hooks/useAuth.hook'
import { useBookmarks } from '@/shared/hooks/useBookmarks.hook'
import { useToast } from '@/shared/components/ToastProvider'
import { StatusBadge } from '@/shared/components/StatusBadge'
import {
  getThreatLevel,
  THREAT_COLORS,
  formatRelativeTime,
} from './campaign.types'

export default function CampaignDetailView() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const { campaign, isLoading, isError, timelineData, graphData, relatedCampaigns, isLoadingRelated } = useCampaignDetail(id)
  const { data: authUser } = useAuth()
  const { isBookmarked, toggleBookmark } = useBookmarks()
  const { toast } = useToast()
  const [_selectedNode, setSelectedNode] = useState<string | null>(null)
  const [timelineTab, setTimelineTab] = useState<'activity' | 'confidence'>('activity')

  if (isLoading) {
    return (
      <div className="space-y-4 p-6">
        {/* Skeleton breadcrumb */}
        <div className="flex items-center gap-3">
          <div className="h-4 w-20 animate-pulse rounded bg-gray-800" />
          <div className="h-5 w-48 animate-pulse rounded bg-gray-800" />
        </div>
        {/* Skeleton two-column */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="h-[480px] animate-pulse rounded-lg bg-gray-800/50" />
          <div className="h-[480px] animate-pulse rounded-lg bg-gray-800/50" />
        </div>
        {/* Skeleton bottom */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="h-64 animate-pulse rounded-lg bg-gray-800/50" />
          <div className="h-64 animate-pulse rounded-lg bg-gray-800/50" />
        </div>
        {/* Skeleton signals/related */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="h-48 animate-pulse rounded-lg bg-gray-800/50" />
          <div className="h-48 animate-pulse rounded-lg bg-gray-800/50" />
        </div>
      </div>
    )
  }

  if (isError || !campaign) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-center">
        <div className="mb-4 rounded-full bg-red-500/10 p-4">
          <svg className="h-8 w-8 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m0 3.75h.008v.008H12v-.008zm0 0a.375.375 0 11-.001-.001.375.375 0 01.001.001zM21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
        <p className="text-lg font-medium text-white">Campaign not found</p>
        <p className="mt-1 text-sm text-gray-400">
          This campaign may have been removed or you may not have permission to view it.
        </p>
        <button
          onClick={() => router.push('/campaigns')}
          className="mt-4 rounded-md border border-gray-700 px-4 py-2 text-sm text-gray-300 transition-colors hover:border-gray-600 hover:text-white"
        >
          Back to campaigns
        </button>
      </div>
    )
  }

  const isGuardianRole = (authUser?.role === 'guardian' || authUser?.role === 'staff')
  const userTrustScore = isGuardianRole ? 1.0 : 0.5
  const displayName = campaign.name ?? `Campaign ${campaign.slug}`
  const threatLevel = getThreatLevel(campaign.coordination_score)
  const threatColor = THREAT_COLORS[threatLevel]

  // Mock bot score data derived from campaign metrics.
  // Replace with actual aggregated member scores when the backend endpoint is available.
  const cs = campaign.coordination_score
  const botScoreData: BotScoreData = {
    automation_score: Math.min(1, cs * 0.95 + 0.02),
    coordination_score: cs,
    posting_regularity: Math.min(1, Math.max(0.05, cs * 0.5 - 0.05)),
    burst_score: Math.min(1, cs * 0.7 + 0.05),
    total_accounts: campaign.account_count ?? 0,
    high_score_count: Math.round((campaign.account_count ?? 0) * Math.min(1, cs * 0.6)),
  }

  return (
    <div className="space-y-5 p-6">
      {/* Breadcrumb header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => router.push('/campaigns')}
            className="flex items-center gap-1.5 shrink-0 rounded-md px-2 py-1 text-sm text-gray-400 transition-colors hover:bg-gray-800 hover:text-white"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
            </svg>
            Campaigns
          </button>
          <svg className="h-4 w-4 shrink-0 text-gray-700" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
          </svg>
          <h1 className="truncate text-lg font-bold text-white">{displayName}</h1>
          <StatusBadge status={campaign.status} />
          {/* Bookmark toggle */}
          <button
            aria-label={isBookmarked(id) ? 'Remove bookmark' : 'Bookmark this campaign'}
            onClick={() => { const wasBookmarked = isBookmarked(id); toggleBookmark(id); toast(wasBookmarked ? 'Bookmark removed' : 'Campaign bookmarked', 'success') }}
            className="shrink-0 rounded-md p-1.5 transition-colors hover:bg-gray-800"
          >
            {isBookmarked(id) ? (
              <svg className="h-5 w-5 text-amber-400" fill="currentColor" viewBox="0 0 24 24">
                <path d="M10.788 3.21c.448-1.077 1.976-1.077 2.424 0l2.082 5.007 5.404.433c1.164.093 1.636 1.545.749 2.305l-4.117 3.527 1.257 5.273c.271 1.136-.964 2.033-1.96 1.425L12 18.354 7.373 21.18c-.996.608-2.231-.29-1.96-1.425l1.257-5.273-4.117-3.527c-.887-.76-.415-2.212.749-2.305l5.404-.433 2.082-5.006z" />
              </svg>
            ) : (
              <svg className="h-5 w-5 text-gray-600 hover:text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.563.563 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z" />
              </svg>
            )}
          </button>
        </div>

        {/* Quick stats and actions in header */}
        <div className="hidden shrink-0 items-center gap-4 lg:flex">
          <div className="flex items-center gap-2">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: threatColor }}
            />
            <span className="text-sm font-bold tabular-nums text-white">
              {Math.round(campaign.coordination_score * 100)}%
            </span>
            <span className="text-xs text-gray-500">coordination</span>
          </div>
          <span className="h-4 w-px bg-gray-800" />
          <span className="text-xs text-gray-500" title={campaign.last_activity_at}>
            Last active {formatRelativeTime(campaign.last_activity_at)}
          </span>
          <span className="h-4 w-px bg-gray-800" />
          <CampaignReportExport
            campaign={campaign}
            campaignId={id}
            relatedCampaigns={relatedCampaigns}
          />
        </div>
      </div>

      {/* Campaign evolution timeline strip */}
      <CampaignEvolutionTimeline campaign={campaign} />

      {/* Narrative drift visualization */}
      <NarrativeDriftPanel campaign={campaign} />

      {/* Two-column: Assessment + Summary left, Timeline/Confidence tabbed right */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <ThreatAssessmentPanel campaign={campaign} />
          <CampaignSummaryPanel campaign={campaign} />
        </div>
        <div>
          {/* Tab switcher */}
          <div className="mb-3 flex rounded-lg border border-gray-800 bg-gray-900/60 p-0.5 w-fit">
            <button
              onClick={() => setTimelineTab('activity')}
              className={`rounded-md px-4 py-1.5 text-xs font-medium transition-all ${
                timelineTab === 'activity'
                  ? 'bg-gray-700 text-white shadow-sm'
                  : 'text-gray-400 hover:text-gray-300'
              }`}
            >
              Activity
            </button>
            <button
              onClick={() => setTimelineTab('confidence')}
              className={`rounded-md px-4 py-1.5 text-xs font-medium transition-all ${
                timelineTab === 'confidence'
                  ? 'bg-gray-700 text-white shadow-sm'
                  : 'text-gray-400 hover:text-gray-300'
              }`}
            >
              Confidence
            </button>
          </div>
          {timelineTab === 'activity' ? (
            <CampaignTimelinePanel
              data={timelineData}
              peakActivity={campaign.peak_activity_at ?? null}
              firstObserved={campaign.first_activity_at}
              lastObserved={campaign.last_activity_at}
            />
          ) : (
            <ConfidenceTrendChart
              campaign={campaign}
              timelineData={timelineData}
            />
          )}
        </div>
      </div>

      {/* Evidence feed and graph below */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <CampaignEvidenceFeed campaignId={id} />
        <CoordinationNetworkGraph
          dto={graphData}
          onNodeSelect={setSelectedNode}
        />
      </div>

      {/* Temporal coordination heatmap */}
      <TemporalCoordinationHeatmap
        data={timelineData}
        firstActivityAt={campaign.first_activity_at}
        lastActivityAt={campaign.last_activity_at}
      />

      {/* IO tactic mapping */}
      <TacticMappingPanel campaign={campaign} />

      {/* Cross-platform coordination flow and account overlap */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <PlatformFlowChart graphData={graphData} />
        <CampaignOverlapChart
          currentCampaign={campaign}
          relatedCampaigns={relatedCampaigns}
        />
      </div>

      {/* Signals and related campaigns */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <CampaignSignalsPanel signals={campaign.signal_flags ?? []} />
        <CampaignRelatedPanel
          campaigns={relatedCampaigns}
          isLoading={isLoadingRelated}
          currentNarratives={campaign.primary_narratives}
          currentHashtags={campaign.primary_hashtags}
          currentCampaignId={id}
        />
      </div>

      {/* Indicators of compromise */}
      <IOCPanel campaign={campaign} campaignId={id} />

      {/* Audit trail */}
      <div className="rounded-lg border border-gray-800 bg-gray-900/50 p-4">
        <CampaignAuditTrail campaignId={id} />
      </div>

      {/* Bot score breakdown */}
      <BotScoreBreakdownPanel data={botScoreData} />

      {/* Workflow panel */}
      <div className="grid grid-cols-1">
        {isGuardianRole ? (
          <GuardianWorkflowPanel
            campaign={campaign}
            userTrustScore={userTrustScore}
          />
        ) : (
          <AnalystReviewPanel
            campaign={campaign}
            userTrustScore={userTrustScore}
          />
        )}
      </div>

      {/* Investigation notes */}
      <CampaignNotesPanel campaignId={id} onNoteSaved={() => toast('Note saved', 'success')} />
    </div>
  )
}
