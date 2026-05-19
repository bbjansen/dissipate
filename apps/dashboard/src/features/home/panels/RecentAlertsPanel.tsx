'use client'

import { PanelShellBasic } from '@/shared/components/PanelShell'
import { RecentAlertsFeed } from '../RecentAlertsFeed'

export function RecentAlertsPanel() {
  return (
    <PanelShellBasic>
      <RecentAlertsFeed />
    </PanelShellBasic>
  )
}
