'use client';

import { PanelShellBasic } from '@/shared/components/panel-shell';
import { AuditActivityChart } from '../audit-activity-chart';

export function AuditTimelinePanelWrapper() {
  return (
    <PanelShellBasic>
      <AuditActivityChart />
    </PanelShellBasic>
  );
}
