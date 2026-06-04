'use client';

import { PanelShellBasic } from '@/shared/components/PanelShell';
import { AlertSeverityTimeline } from '../AlertSeverityTimeline';

export function AlertTimelinePanel() {
  return (
    <PanelShellBasic>
      <AlertSeverityTimeline />
    </PanelShellBasic>
  );
}
