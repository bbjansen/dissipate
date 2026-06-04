'use client';

import { PanelShellBasic } from '@/shared/components/PanelShell';
import { AlertResponseTracker } from '../AlertResponseTracker';

export function AlertResponsePanel() {
  return (
    <PanelShellBasic>
      <AlertResponseTracker />
    </PanelShellBasic>
  );
}
