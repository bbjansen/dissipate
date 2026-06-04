'use client';

import { PanelShellBasic } from '@/shared/components/PanelShell';
import { InvestigationListPanel } from '../components/InvestigationListPanel';

export function InvestigationListPanelWrapper() {
  return (
    <PanelShellBasic>
      <InvestigationListPanel />
    </PanelShellBasic>
  );
}
