'use client';

import { PanelShellBasic } from '@/shared/components/PanelShell';
import { AuditActivityChart } from '../AuditActivityChart';

export function AuditTimelinePanelWrapper() {
  return (
    <PanelShellBasic>
      <AuditActivityChart />
    </PanelShellBasic>
  );
}
