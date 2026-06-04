'use client';

import { PanelShellBasic } from '@/shared/components/PanelShell';
import { KpiCardRow } from '../KpiCardRow';

export function KpiCardsPanel() {
  return (
    <PanelShellBasic>
      <KpiCardRow />
    </PanelShellBasic>
  );
}
