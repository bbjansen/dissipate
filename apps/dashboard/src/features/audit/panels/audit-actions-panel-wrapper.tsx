'use client';

import { PanelShellBasic } from '@/shared/components/panel-shell';
import { AuditActionBreakdown } from '../audit-action-breakdown';

export function AuditActionsPanelWrapper() {
  return (
    <PanelShellBasic>
      <AuditActionBreakdown />
    </PanelShellBasic>
  );
}
