'use client';

// Investigation detail panels for the universal ("custom dashboard") workspace.
// The investigation-detail page provides InvestigationDetailProvider itself;
// in the universal workspace these wrap the same panel components with a
// paste-ID prompt + provider so they can run without a parent detail page.

import { DetailPanelWrapper } from '@/shared/workspace/detail-panel-wrapper';
import { InvestigationDetailProvider } from '@/features/investigations/context/investigation-detail-context';
import { PanelShellBasic as PanelShell } from '@/shared/components/panel-shell';
import { EvidenceBoardPanel } from '@/features/investigations/components/evidence-board-panel';
import { InvestigationNotesPanel } from '@/features/investigations/components/investigation-notes-panel';
import { InvestigationTimelinePanel } from '@/features/investigations/components/investigation-timeline-panel';
import { InvestigationSummaryPanel } from '@/features/investigations/components/investigation-summary-panel';
import { InvestigationActionsPanel } from '@/features/investigations/components/investigation-actions-panel';

function withInvestigationId(Inner: React.FC): React.FC {
  return function WorkspaceInvestigationPanel() {
    return (
      <DetailPanelWrapper label="Investigation ID" placeholder="Paste investigation UUID...">
        {(investigationId) => (
          <InvestigationDetailProvider investigationId={investigationId}>
            <PanelShell>
              <Inner />
            </PanelShell>
          </InvestigationDetailProvider>
        )}
      </DetailPanelWrapper>
    );
  };
}

export const workspaceInvestigationDetailPanels: Record<string, React.FC> = {
  'evidence-board': withInvestigationId(EvidenceBoardPanel),
  'investigation-notes': withInvestigationId(InvestigationNotesPanel),
  'investigation-timeline': withInvestigationId(InvestigationTimelinePanel),
  'investigation-summary': withInvestigationId(InvestigationSummaryPanel),
  'investigation-actions': withInvestigationId(InvestigationActionsPanel),
};
