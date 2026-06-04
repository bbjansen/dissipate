import { workspaceAccountDetailPanels } from './AccountDetailPanels';
import { workspaceCampaignDetailPanels } from './CampaignDetailPanels';
import { workspaceEntityDetailPanels } from './EntityDetailPanels';

/**
 * All detail panel components for the universal workspace.
 * These wrap detail panels with a "paste ID" prompt flow so they
 * can function without a parent detail page context.
 */
export const workspaceDetailPanelComponents: Record<string, React.FC> = {
  ...workspaceAccountDetailPanels,
  ...workspaceCampaignDetailPanels,
  ...workspaceEntityDetailPanels,
};
