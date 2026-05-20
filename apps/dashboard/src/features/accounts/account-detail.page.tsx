'use client'

import { useMemo } from 'react'
import dynamic from 'next/dynamic'
import {
  type WorkspaceConfig,
} from '@/shared/components/DockviewWorkspace'
import { WorkspaceLoadingFallback } from '@/shared/components/WorkspaceLoadingFallback'
import {
  ACCOUNT_DETAIL_PANELS,
  ACCOUNT_DETAIL_PRESETS,
  buildAccountDetailPreset,
  guestPanels,
} from '@/features/accounts/account-detail.workspace'
import { panelComponents } from './panels/detail'

const DockviewWorkspace = dynamic(
  () => import('@/shared/components/DockviewWorkspace').then(m => m.DockviewWorkspace),
  { ssr: false, loading: () => <WorkspaceLoadingFallback /> },
)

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
      defaultPreset: 'full-profile',
      backHref: '/accounts',
    }),
    [accountId],
  )

  return <DockviewWorkspace config={config} guestPanels={guestPanels} />
}
