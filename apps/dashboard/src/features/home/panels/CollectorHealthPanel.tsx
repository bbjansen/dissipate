'use client'

import { PanelShellBasic } from '@/shared/components/PanelShell'
import { CollectorHealthSummary } from '../CollectorHealthSummary'

export function CollectorHealthPanel() {
  return (
    <PanelShellBasic>
      <CollectorHealthSummary />
    </PanelShellBasic>
  )
}
