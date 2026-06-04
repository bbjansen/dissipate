'use client';

import { PanelShellBasic } from '@/shared/components/panel-shell';
import { InvestigationListPanel } from '../components/investigation-list-panel';

export function InvestigationListPanelWrapper() {
  return (
    <PanelShellBasic>
      <InvestigationListPanel />
    </PanelShellBasic>
  );
}
