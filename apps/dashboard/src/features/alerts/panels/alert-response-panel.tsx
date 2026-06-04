'use client';

import { PanelShellBasic } from '@/shared/components/panel-shell';
import { AlertResponseTracker } from '../alert-response-tracker';

export function AlertResponsePanel() {
  return (
    <PanelShellBasic>
      <AlertResponseTracker />
    </PanelShellBasic>
  );
}
