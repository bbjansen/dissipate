'use client';

import { PanelShellBasic } from '@/shared/components/PanelShell';
import { AuditActionBreakdown } from '../AuditActionBreakdown';

export function AuditActionsPanelWrapper() {
  return (
    <PanelShellBasic>
      <AuditActionBreakdown />
    </PanelShellBasic>
  );
}
