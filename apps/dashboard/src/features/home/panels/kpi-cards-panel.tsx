'use client';

import { PanelShellBasic } from '@/shared/components/panel-shell';
import { KpiCardRow } from '../kpi-card-row';

export function KpiCardsPanel() {
  return (
    <PanelShellBasic>
      <KpiCardRow />
    </PanelShellBasic>
  );
}
