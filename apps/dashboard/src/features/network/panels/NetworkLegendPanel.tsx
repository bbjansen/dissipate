'use client';

import { PanelShellBasic } from '@/shared/components/PanelShell';
import { NetworkLegend } from '../NetworkLegend';

export function NetworkLegendPanel() {
  return (
    <PanelShellBasic>
      <NetworkLegend />
    </PanelShellBasic>
  );
}
