'use client';

import { PanelShellBasic } from '@/shared/components/panel-shell';
import { NetworkLegend } from '../network-legend';

export function NetworkLegendPanel() {
  return (
    <PanelShellBasic>
      <NetworkLegend />
    </PanelShellBasic>
  );
}
