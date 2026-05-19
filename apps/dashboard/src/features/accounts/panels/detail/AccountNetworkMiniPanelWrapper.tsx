'use client'

import dynamic from 'next/dynamic'
import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace'
import { useAccountDetailContext } from '@/features/accounts/AccountDetailContext'

const AccountNetworkMini = dynamic(
  () =>
    import('@/features/accounts/AccountNetworkMini').then(
      (m) => m.AccountNetworkMini,
    ),
  { ssr: false },
)

export function AccountNetworkMiniPanelWrapper(_props: IDockviewPanelProps) {
  const { accountId, account } = useAccountDetailContext()
  return (
    <PanelShell>
      <AccountNetworkMini
        accountId={accountId}
        automationScore={account?.automation_score ?? 0}
        coordinationScore={account?.coordination_score ?? 0}
      />
    </PanelShell>
  )
}
