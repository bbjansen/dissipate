'use client';

import { PanelShellBasic } from '@/shared/components/panel-shell';
import { AlertGeographicBreakdown } from '../alert-geographic-breakdown';

export function AlertGeographicPanel() {
  return (
    <PanelShellBasic>
      <AlertGeographicBreakdown />
    </PanelShellBasic>
  );
}
