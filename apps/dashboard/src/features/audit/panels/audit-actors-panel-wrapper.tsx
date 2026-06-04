'use client';

import { PanelShellBasic } from '@/shared/components/panel-shell';
import { AuditActorActivity } from '../audit-actor-activity';

export function AuditActorsPanelWrapper() {
  return (
    <PanelShellBasic>
      <AuditActorActivity />
    </PanelShellBasic>
  );
}
