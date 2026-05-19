'use client'

import { PanelShellBasic } from '@/shared/components/PanelShell'
import { TopSuspiciousAccounts } from '../TopSuspiciousAccounts'

export function TopSuspiciousPanel() {
  return (
    <PanelShellBasic>
      <TopSuspiciousAccounts />
    </PanelShellBasic>
  )
}
