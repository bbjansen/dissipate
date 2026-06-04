'use client';

import { PanelShellBasic } from '@/shared/components/panel-shell';
import { AlertSeverityTimeline } from '../alert-severity-timeline';

export function AlertTimelinePanel() {
  return (
    <PanelShellBasic>
      <AlertSeverityTimeline />
    </PanelShellBasic>
  );
}
