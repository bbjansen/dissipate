'use client';

import { PanelShellBasic } from '@/shared/components/PanelShell';
import { ThroughputSparkline } from '../ThroughputSparkline';

export function ThroughputPanel() {
  return (
    <PanelShellBasic>
      <ThroughputSparkline />
    </PanelShellBasic>
  );
}
