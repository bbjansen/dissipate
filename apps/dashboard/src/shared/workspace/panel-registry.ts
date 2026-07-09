import { campaignPanelComponents } from '@/features/campaigns/panels';
import { accountPanelComponents } from '@/features/accounts/panels';
import { entityPanelComponents } from '@/features/entities/panels';
import { alertPanelComponents } from '@/features/alerts/panels';
import { investigationPanelComponents } from '@/features/investigations/panels';
import { auditPanelComponents } from '@/features/audit/panels';
import { networkPanelComponents } from '@/features/network/panels';
import { homePanelComponents } from '@/features/home/panels';
import { activityPanelComponents } from '@/features/activity/panels';
import { radarPanelComponents } from '@/features/radar/panels';
import { workspaceNativePanelComponents } from '@/features/workspace/panels/native-panels';
import { workspaceDetailPanelComponents } from '@/shared/workspace/detail-panels';

// Central panel registry — aggregates all feature panel exports for the universal workspace.
// Detail panels (account, campaign, entity) use a paste-ID prompt flow
// so they can function without a parent detail page context.

export const allPanelComponents: Record<string, React.FC> = {
  ...campaignPanelComponents,
  ...accountPanelComponents,
  ...entityPanelComponents,
  ...alertPanelComponents,
  ...investigationPanelComponents,
  ...auditPanelComponents,
  ...networkPanelComponents,
  ...homePanelComponents,
  ...activityPanelComponents,
  ...radarPanelComponents,
  ...workspaceNativePanelComponents,
  ...workspaceDetailPanelComponents,
};
