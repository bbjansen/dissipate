import { campaignPanelComponents } from '@/features/campaigns/panels'
import { accountPanelComponents } from '@/features/accounts/panels'
import { entityPanelComponents } from '@/features/entities/panels'
import { alertPanelComponents } from '@/features/alerts/panels'
import { investigationPanelComponents } from '@/features/investigations/panels'
import { auditPanelComponents } from '@/features/audit/panels'
import { networkPanelComponents } from '@/features/network/panels'
import { homePanelComponents } from '@/features/home/panels'
import { activityPanelComponents } from '@/features/activity/panels'

// Central panel registry — aggregates all feature panel exports for the universal workspace.
// Features are added here as they migrate to the new panel architecture.
// Once all features migrate, WorkspacePanelWrappers.tsx is deleted.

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
}
