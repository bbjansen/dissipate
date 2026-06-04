'use client';

import { PanelShellBasic } from '@/shared/components/PanelShell';
import { AlertGeographicBreakdown } from '../AlertGeographicBreakdown';

export function AlertGeographicPanel() {
  return (
    <PanelShellBasic>
      <AlertGeographicBreakdown />
    </PanelShellBasic>
  );
}
