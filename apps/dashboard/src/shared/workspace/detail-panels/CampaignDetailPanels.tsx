/* eslint-disable max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { DetailPanelWrapper } from '@/shared/workspace/DetailPanelWrapper';
import {
  CampaignDetailProvider,
  useCampaignDetailContext,
} from '@/features/campaigns/CampaignDetailContext';
import { PanelShellBasic as PanelShell } from '@/shared/components/PanelShell';
import { CampaignSummaryPanel } from '@/features/campaigns/CampaignSummaryPanel';
import { CampaignEvidenceFeed } from '@/features/campaigns/CampaignEvidenceFeed';
import { CampaignTimelinePanel } from '@/features/campaigns/CampaignTimelinePanel';
import { CampaignEvolutionTimeline } from '@/features/campaigns/CampaignEvolutionTimeline';
import { CampaignSignalsPanel } from '@/features/campaigns/CampaignSignalsPanel';
import { CampaignRelatedPanel } from '@/features/campaigns/CampaignRelatedPanel';
import { ThreatAssessmentPanel } from '@/features/campaigns/ThreatAssessmentPanel';
import { TacticMappingPanel } from '@/features/campaigns/TacticMappingPanel';
import { IOCPanel } from '@/features/campaigns/IOCPanel';
import { ConfidenceTrendChart } from '@/features/campaigns/ConfidenceTrendChart';
import { CampaignOverlapChart } from '@/features/campaigns/CampaignOverlapChart';
import { GuardianWorkflowPanel } from '@/features/guardian/GuardianWorkflowPanel';
import { AnalystReviewPanel } from '@/features/review/AnalystReviewPanel';
import { CampaignNotesPanel } from '@/features/campaigns/CampaignNotesPanel';
import { BotScoreBreakdownPanel } from '@/features/campaigns/BotScoreBreakdownPanel';
import { CoordinationNetworkGraph } from '@/features/network/CoordinationNetworkGraph';

// ---------------------------------------------------------------------------
// Helper
// ---------------------------------------------------------------------------

function withCampaignId(Inner: React.FC): React.FC {
  return function WorkspaceCampaignPanel() {
    return (
      <DetailPanelWrapper label="Campaign ID" placeholder="Paste campaign UUID...">
        {(campaignId) => (
          <CampaignDetailProvider campaignId={campaignId}>
            <Inner />
          </CampaignDetailProvider>
        )}
      </DetailPanelWrapper>
    );
  };
}

// ---------------------------------------------------------------------------
// Inner renderers
// ---------------------------------------------------------------------------

function SummaryInner() {
  const { campaign } = useCampaignDetailContext();
  if (!campaign) return null;
  return (
    <PanelShell>
      <CampaignSummaryPanel campaign={campaign} />
    </PanelShell>
  );
}

function EvidenceInner() {
  const { campaignId } = useCampaignDetailContext();
  return (
    <PanelShell>
      <CampaignEvidenceFeed campaignId={campaignId} />
    </PanelShell>
  );
}

function TimelineInner() {
  const { campaign, timelineData } = useCampaignDetailContext();
  if (!campaign) return null;
  return (
    <PanelShell>
      <CampaignTimelinePanel
        data={timelineData}
        peakActivity={campaign.peak_activity_at ?? null}
        firstObserved={campaign.first_activity_at}
        lastObserved={campaign.last_activity_at}
      />
    </PanelShell>
  );
}

function EvolutionInner() {
  const { campaign } = useCampaignDetailContext();
  if (!campaign) return null;
  return (
    <PanelShell>
      <CampaignEvolutionTimeline campaign={campaign} />
    </PanelShell>
  );
}

function SignalsInner() {
  const { campaign } = useCampaignDetailContext();
  if (!campaign) return null;
  return (
    <PanelShell>
      <CampaignSignalsPanel signals={campaign.signal_flags ?? []} />
    </PanelShell>
  );
}

function RelatedInner() {
  const { campaign, relatedCampaigns, isLoadingRelated } = useCampaignDetailContext();
  if (!campaign) return null;
  return (
    <PanelShell>
      <CampaignRelatedPanel
        campaigns={relatedCampaigns}
        isLoading={isLoadingRelated}
        currentNarratives={campaign.primary_narratives}
      />
    </PanelShell>
  );
}

function NetworkInner() {
  const { graphData } = useCampaignDetailContext();
  if (!graphData) {
    return (
      <PanelShell>
        <div className="flex h-full items-center justify-center text-xs text-content-muted">
          Loading graph...
        </div>
      </PanelShell>
    );
  }
  return (
    <PanelShell>
      <CoordinationNetworkGraph dto={graphData} />
    </PanelShell>
  );
}

function ThreatInner() {
  const { campaign } = useCampaignDetailContext();
  if (!campaign) return null;
  return (
    <PanelShell>
      <ThreatAssessmentPanel campaign={campaign} />
    </PanelShell>
  );
}

function TacticsInner() {
  const { campaign } = useCampaignDetailContext();
  if (!campaign) return null;
  return (
    <PanelShell>
      <TacticMappingPanel campaign={campaign} />
    </PanelShell>
  );
}

function IOCInner() {
  const { campaign, campaignId } = useCampaignDetailContext();
  if (!campaign) return null;
  return (
    <PanelShell>
      <IOCPanel campaign={campaign} campaignId={campaignId} />
    </PanelShell>
  );
}

function ConfidenceInner() {
  const { campaign, timelineData } = useCampaignDetailContext();
  if (!campaign) return null;
  return (
    <PanelShell>
      <ConfidenceTrendChart campaign={campaign} timelineData={timelineData} />
    </PanelShell>
  );
}

function OverlapInner() {
  const { campaign, relatedCampaigns } = useCampaignDetailContext();
  if (!campaign) return null;
  return (
    <PanelShell>
      <CampaignOverlapChart currentCampaign={campaign} relatedCampaigns={relatedCampaigns} />
    </PanelShell>
  );
}

function WorkflowInner() {
  const { campaign, isGuardianRole, userTrustScore } = useCampaignDetailContext();
  if (!campaign) return null;
  return (
    <PanelShell>
      {isGuardianRole ? (
        <GuardianWorkflowPanel campaign={campaign} userTrustScore={userTrustScore} />
      ) : (
        <AnalystReviewPanel campaign={campaign} userTrustScore={userTrustScore} />
      )}
    </PanelShell>
  );
}

function NotesInner() {
  const { campaignId } = useCampaignDetailContext();
  return (
    <PanelShell>
      <CampaignNotesPanel campaignId={campaignId} />
    </PanelShell>
  );
}

function BotScoreInner() {
  const { botScoreData } = useCampaignDetailContext();
  return (
    <PanelShell>
      <BotScoreBreakdownPanel data={botScoreData} />
    </PanelShell>
  );
}

// ---------------------------------------------------------------------------
// Exported workspace panel components
// ---------------------------------------------------------------------------

export const workspaceCampaignDetailPanels: Record<string, React.FC> = {
  'campaign-summary': withCampaignId(SummaryInner),
  'campaign-evidence': withCampaignId(EvidenceInner),
  'campaign-timeline': withCampaignId(TimelineInner),
  'campaign-evolution': withCampaignId(EvolutionInner),
  'campaign-signals': withCampaignId(SignalsInner),
  'campaign-related': withCampaignId(RelatedInner),
  'campaign-network': withCampaignId(NetworkInner),
  'campaign-threat': withCampaignId(ThreatInner),
  'campaign-tactics': withCampaignId(TacticsInner),
  'campaign-ioc': withCampaignId(IOCInner),
  'campaign-confidence': withCampaignId(ConfidenceInner),
  'campaign-overlap': withCampaignId(OverlapInner),
  'campaign-workflow': withCampaignId(WorkflowInner),
  'campaign-notes': withCampaignId(NotesInner),
  'campaign-botscore': withCampaignId(BotScoreInner),
};
