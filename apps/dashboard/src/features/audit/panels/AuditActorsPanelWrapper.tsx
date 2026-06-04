'use client';

import { PanelShellBasic } from '@/shared/components/PanelShell';
import { AuditActorActivity } from '../AuditActorActivity';

export function AuditActorsPanelWrapper() {
  return (
    <PanelShellBasic>
      <AuditActorActivity />
    </PanelShellBasic>
  );
}
