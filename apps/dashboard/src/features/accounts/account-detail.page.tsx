'use client'

import { useMemo } from 'react'
import { DockviewWorkspace, type WorkspaceConfig } from '@/shared/components/DockviewWorkspace'
import {
  ACCOUNT_DETAIL_PANELS,
  ACCOUNT_DETAIL_PRESETS,
  ACCOUNT_DETAIL_DEFAULT_PRESET,
  buildAccountDetailPreset,
  guestPanels,
} from '@/features/accounts/account-detail.workspace'
import { panelComponents } from './panels/detail'

// ---------------------------------------------------------------------------
// Inner workspace (needs context)
// ---------------------------------------------------------------------------

export function AccountDetailPageInner({ accountId }: { accountId: string }) {
  const config = useMemo<WorkspaceConfig>(
    () => ({
      pageId: `account-${accountId}`,
      title: 'Account Detail',
      subtitle: accountId.length > 14
        ? `${accountId.slice(0, 8)}\u2026${accountId.slice(-4)}`
        : accountId,
      components: panelComponents,
      panels: ACCOUNT_DETAIL_PANELS,
      presets: ACCOUNT_DETAIL_PRESETS,
      buildPreset: buildAccountDetailPreset,
      defaultPreset: ACCOUNT_DETAIL_DEFAULT_PRESET,
      backHref: '/accounts',
    }),
    [accountId],
  )

  return <DockviewWorkspace config={config} guestPanels={guestPanels} />
}
