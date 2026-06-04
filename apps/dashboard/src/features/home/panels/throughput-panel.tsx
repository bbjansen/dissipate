'use client';

import { PanelShellBasic } from '@/shared/components/panel-shell';
import { ThroughputSparkline } from '../throughput-sparkline';

export function ThroughputPanel() {
  return (
    <PanelShellBasic>
      <ThroughputSparkline />
    </PanelShellBasic>
  );
}
