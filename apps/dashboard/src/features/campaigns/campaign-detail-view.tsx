/* eslint-disable jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions, max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { useCampaignDetail } from './campaign-detail-view.hook';
import { CampaignSummaryPanel } from './campaign-summary-panel';
import { CampaignEvidenceFeed } from './campaign-evidence-feed';
import { CampaignTimelinePanel } from './campaign-timeline-panel';
import { CampaignSignalsPanel } from './campaign-signals-panel';
import { CampaignRelatedPanel } from './campaign-related-panel';
import { CampaignAuditTrail } from './campaign-audit-trail';
import { CampaignEvolutionTimeline } from './campaign-evolution-timeline';
import { BotScoreBreakdownPanel } from './bot-score-breakdown-panel';
import type { BotScoreData } from './bot-score-breakdown-panel';
import { CoordinationNetworkGraph } from '@/features/network/coordination-network-graph';
import { GuardianWorkflowPanel } from '@/features/guardian/guardian-workflow-panel';
import { AnalystReviewPanel } from '@/features/review/analyst-review-panel';
import { CampaignNotesPanel } from './campaign-notes-panel';
import { CampaignReportExport } from './campaign-report-export';
import { ThreatAssessmentPanel } from './threat-assessment-panel';
import { TacticMappingPanel } from './tactic-mapping-panel';
import { IOCPanel } from './ioc-panel';
import { ConfidenceTrendChart } from './confidence-trend-chart';
import { CampaignOverlapChart } from './campaign-overlap-chart';
import { PlatformFlowChart } from './platform-flow-chart';
import { useAuth } from '@/shared/hooks/use-auth.hook';
import { useBookmarks } from '@/shared/hooks/use-bookmarks.hook';
import { useToast } from '@/shared/components/toast-provider';
import { useAuthStore } from '@/shared/stores/auth.store';
import { StatusBadge } from '@/shared/components/status-badge';
import { getThreatLevel, THREAT_COLORS, formatRelativeTime } from './campaign.types';

export default function CampaignDetailView() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const {
    campaign,
    isLoading,
    isError,
    timelineData,
    graphData,
    relatedCampaigns,
    isLoadingRelated,
  } = useCampaignDetail(id);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const { data: authUser } = useAuth();
  const { isBookmarked, toggleBookmark } = useBookmarks();
  const { toast } = useToast();
  const [_selectedNode, setSelectedNode] = useState<string | null>(null);
  const [notesOpen, setNotesOpen] = useState(false);
  const [deepAnalysisOpen, setDeepAnalysisOpen] = useState(false);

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
    );
  }

  if (isError || !campaign) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-center">
        <div className="mb-4 rounded-full bg-red-500/10 p-4">
          <svg
            className="h-8 w-8 text-red-400"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 9v3.75m0 3.75h.008v.008H12v-.008zm0 0a.375.375 0 11-.001-.001.375.375 0 01.001.001zM21 12a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
        </div>
        <p className="text-xs font-medium text-content">Campaign not found</p>
        <p className="mt-1 text-xs text-content-secondary">
          This campaign may have been removed or you may not have permission to view it.
        </p>
        <button
          onClick={() => router.push('/campaigns')}
          className="mt-4 rounded-md border border-border px-4 py-2 text-xs text-content transition-colors hover:border-gray-600 hover:text-white"
        >
          Back to campaigns
        </button>
      </div>
    );
  }

  const isGuardianRole = authUser?.role === 'guardian' || authUser?.role === 'staff';
  const userTrustScore = isGuardianRole ? 1.0 : 0.5;
  const displayName = campaign.name ?? `Campaign ${campaign.slug}`;
  const threatLevel = getThreatLevel(campaign.coordination_score);
  const threatColor = THREAT_COLORS[threatLevel];

  // Bot score data derived from campaign metrics.
  const cs = campaign.coordination_score;
  const botScoreData: BotScoreData = {
    automation_score: Math.min(1, cs * 0.95 + 0.02),
    coordination_score: cs,
    posting_regularity: Math.min(1, Math.max(0.05, cs * 0.5 - 0.05)),
    burst_score: Math.min(1, cs * 0.7 + 0.05),
    total_accounts: campaign.account_count ?? 0,
    high_score_count: Math.round((campaign.account_count ?? 0) * Math.min(1, cs * 0.6)),
  };

  return (
    <div className="relative">
      {/* Main content area - shrinks when notes sidebar is open */}
      <div className={`space-y-5 p-6 transition-all duration-300 ${notesOpen ? 'mr-[420px]' : ''}`}>
        {/* Breadcrumb header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => router.push('/campaigns')}
              className="flex items-center gap-1.5 shrink-0 rounded-md px-2 py-1 text-xs text-content-secondary transition-colors hover:bg-gray-800 hover:text-white"
            >
              <svg
                className="h-4 w-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M15.75 19.5L8.25 12l7.5-7.5"
                />
              </svg>
              Campaigns
            </button>
            <svg
              className="h-4 w-4 shrink-0 text-gray-700"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.5}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
            </svg>
            <h1 className="truncate text-xs font-bold text-content">{displayName}</h1>
            <StatusBadge status={campaign.status} />
            {/* Bookmark toggle */}
            <button
              aria-label={isBookmarked(id) ? 'Remove bookmark' : 'Bookmark this campaign'}
              onClick={() => {
                if (!isAuthenticated) return;
                const wasBookmarked = isBookmarked(id);
                toggleBookmark(id);
                toast(wasBookmarked ? 'Bookmark removed' : 'Campaign bookmarked', 'success');
              }}
              disabled={!isAuthenticated}
              title={!isAuthenticated ? 'Connect with X to use this feature' : undefined}
              className={`shrink-0 rounded-md p-1.5 transition-colors ${!isAuthenticated ? 'opacity-50 cursor-not-allowed' : 'hover:bg-gray-800'}`}
            >
              {isBookmarked(id) ? (
                <svg className="h-5 w-5 text-amber-400" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M10.788 3.21c.448-1.077 1.976-1.077 2.424 0l2.082 5.007 5.404.433c1.164.093 1.636 1.545.749 2.305l-4.117 3.527 1.257 5.273c.271 1.136-.964 2.033-1.96 1.425L12 18.354 7.373 21.18c-.996.608-2.231-.29-1.96-1.425l1.257-5.273-4.117-3.527c-.887-.76-.415-2.212.749-2.305l5.404-.433 2.082-5.006z" />
                </svg>
              ) : (
                <svg
                  className="h-5 w-5 text-content-muted hover:text-amber-400"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={1.5}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.563.563 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z"
                  />
                </svg>
              )}
            </button>
          </div>

          {/* Quick stats, notes toggle, and actions in header */}
          <div className="hidden shrink-0 items-center gap-4 lg:flex">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: threatColor }} />
              <span className="text-xs font-bold font-mono tabular-nums text-content">
                {Math.round(campaign.coordination_score * 100)}%
              </span>
              <span className="text-xs text-content-muted">coordination</span>
            </div>
            <span className="h-4 w-px bg-gray-800" />
            <span className="text-xs text-content-muted" title={campaign.last_activity_at}>
              Last active {formatRelativeTime(campaign.last_activity_at)}
            </span>
            <span className="h-4 w-px bg-gray-800" />
            {/* Notes sidebar toggle */}
            <button
              onClick={() => {
                if (isAuthenticated) setNotesOpen((prev) => !prev);
              }}
              disabled={!isAuthenticated}
              title={!isAuthenticated ? 'Connect with X to use this feature' : undefined}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                !isAuthenticated
                  ? 'opacity-50 cursor-not-allowed text-content-secondary'
                  : notesOpen
                    ? 'bg-cyan-500/10 text-accent ring-1 ring-cyan-500/30'
                    : 'text-content-secondary hover:bg-white/[0.04] hover:text-white'
              }`}
            >
              <svg
                className="h-3.5 w-3.5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0115.75 21H5.25A2.25 2.25 0 013 18.75V8.25A2.25 2.25 0 015.25 6H10"
                />
              </svg>
              Notes
            </button>
            <CampaignReportExport
              campaign={campaign}
              campaignId={id}
              relatedCampaigns={relatedCampaigns}
            />
          </div>
        </div>

        {/* Row 1: Campaign evolution timeline (thin strip) */}
        <CampaignEvolutionTimeline campaign={campaign} />

        {/* Row 2: Threat Assessment + Summary/Score Card (2 cols) */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="space-y-4">
            <ThreatAssessmentPanel campaign={campaign} />
            <BotScoreBreakdownPanel data={botScoreData} />
          </div>
          <CampaignSummaryPanel campaign={campaign} />
        </div>

        {/* Row 3: Activity Timeline + Confidence Trend (2 cols, NO tabs) */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <CampaignTimelinePanel
            data={timelineData}
            peakActivity={campaign.peak_activity_at ?? null}
            firstObserved={campaign.first_activity_at}
            lastObserved={campaign.last_activity_at}
          />
          <ConfidenceTrendChart campaign={campaign} timelineData={timelineData} />
        </div>

        {/* Row 4: Evidence Feed + Network Graph (2 cols) */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <CampaignEvidenceFeed campaignId={id} />
          <CoordinationNetworkGraph dto={graphData} onNodeSelect={setSelectedNode} />
        </div>

        {/* Row 5: Signals + Related Campaigns (2 cols) */}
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

        {/* Row 6: IOC Panel + Tactic Mapping (2 cols) */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <IOCPanel campaign={campaign} campaignId={id} />
          <TacticMappingPanel campaign={campaign} />
        </div>

        {/* Deep Analysis (expandable) -- Platform Flow + Campaign Overlap + Audit Trail */}
        <div className="space-y-3">
          <button
            onClick={() => setDeepAnalysisOpen((prev) => !prev)}
            className="flex w-full items-center justify-between rounded-lg border border-border bg-surface-card px-4 py-3 text-xs font-medium text-content-secondary transition-colors hover:border-border hover:text-white"
          >
            <span className="flex items-center gap-2">
              <svg
                className="h-4 w-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M9.75 3.104v5.714a2.25 2.25 0 01-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 014.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 14.5M14.25 3.104c.251.023.501.05.75.082M19.8 14.5a2.25 2.25 0 010 3l-3.3 3.3a2.25 2.25 0 01-3 0L10.2 17.5a2.25 2.25 0 010-3l3.3-3.3a2.25 2.25 0 013 0l3.3 3.3z"
                />
              </svg>
              Deep Analysis
            </span>
            <svg
              className={`h-4 w-4 transition-transform ${deepAnalysisOpen ? 'rotate-180' : ''}`}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
            </svg>
          </button>
          {deepAnalysisOpen && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <PlatformFlowChart graphData={graphData} />
                <CampaignOverlapChart
                  currentCampaign={campaign}
                  relatedCampaigns={relatedCampaigns}
                />
              </div>
              <div className="rounded-lg border border-border bg-surface-card p-4">
                <CampaignAuditTrail campaignId={id} />
              </div>
            </div>
          )}
        </div>

        {/* Row 7: Workflow buttons (confirm/dispute/retract) */}
        {isAuthenticated && (
          <div className="grid grid-cols-1">
            {isGuardianRole ? (
              <GuardianWorkflowPanel campaign={campaign} userTrustScore={userTrustScore} />
            ) : (
              <AnalystReviewPanel campaign={campaign} userTrustScore={userTrustScore} />
            )}
          </div>
        )}
      </div>

      {/* Investigation Notes -- slide-out right sidebar */}
      <div
        className={`fixed right-0 top-0 z-40 h-full w-[420px] transform border-l border-border bg-surface shadow-2xl shadow-black/50 transition-transform duration-300 ${
          notesOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="flex h-full flex-col">
          {/* Sidebar header */}
          <div className="flex items-center justify-between border-b border-border px-5 py-3">
            <h2 className="text-xs font-semibold text-content">Investigation Notes</h2>
            <button
              onClick={() => setNotesOpen(false)}
              className="rounded-md p-1.5 text-content-muted transition-colors hover:bg-gray-800 hover:text-white"
              aria-label="Close notes"
            >
              <svg
                className="h-4 w-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          {/* Sidebar content */}
          <div className="flex-1 overflow-y-auto p-4">
            <CampaignNotesPanel
              campaignId={id}
              onNoteSaved={() => toast('Note saved', 'success')}
            />
          </div>
        </div>
      </div>

      {/* Overlay backdrop when notes sidebar is open (mobile) */}
      {notesOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/30 lg:hidden"
          onClick={() => setNotesOpen(false)}
        />
      )}
    </div>
  );
}
