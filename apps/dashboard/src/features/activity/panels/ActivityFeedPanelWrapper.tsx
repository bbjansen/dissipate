'use client'

import { PanelShellBasic } from '@/shared/components/PanelShell'
import { ActivityFeed } from '../ActivityFeed'

export function ActivityFeedPanelWrapper() {
  return (
    <PanelShellBasic>
      <ActivityFeed />
    </PanelShellBasic>
  )
}
