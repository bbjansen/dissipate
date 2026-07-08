import { workspaceAccountDetailPanels } from './account-detail-panels';
import { workspaceCampaignDetailPanels } from './campaign-detail-panels';
import { workspaceEntityDetailPanels } from './entity-detail-panels';
import { workspaceInvestigationDetailPanels } from './investigation-detail-panels';

/**
 * All detail panel components for the universal workspace.
 * These wrap detail panels with a "paste ID" prompt flow so they
 * can function without a parent detail page context.
 */
export const workspaceDetailPanelComponents: Record<string, React.FC> = {
  ...workspaceAccountDetailPanels,
  ...workspaceCampaignDetailPanels,
  ...workspaceEntityDetailPanels,
  ...workspaceInvestigationDetailPanels,
};
